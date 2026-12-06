using System.Threading.Channels;
using Microsoft.EntityFrameworkCore;
using Plastchim.Api.Assistant;
using Plastchim.Api.Data;

namespace Plastchim.Api.Chat;

/// <summary>Черга запитів до моделі (щоб не тримати виклик хаба).</summary>
public class AssistantQueue
{
    readonly Channel<MessageDto> _channel = Channel.CreateUnbounded<MessageDto>();
    public void Enqueue(MessageDto userMessage) => _channel.Writer.TryWrite(userMessage);
    public IAsyncEnumerable<MessageDto> ReadAll(CancellationToken ct) => _channel.Reader.ReadAllAsync(ct);
}

/// <summary>Налаштування асистента (секція "Assistant" в appsettings).</summary>
public class AssistantOptions
{
    /// <summary>
    /// "anthropic" — справжні виклики Claude; "demo" — заглушка без API;
    /// "auto" (за замовчуванням) — anthropic, якщо задано ANTHROPIC_API_KEY, інакше demo.
    /// </summary>
    public string Provider { get; set; } = "auto";

    public bool UseAnthropic =>
        Provider.Equals("anthropic", StringComparison.OrdinalIgnoreCase)
        || (Provider.Equals("auto", StringComparison.OrdinalIgnoreCase)
            && !string.IsNullOrEmpty(Environment.GetEnvironmentVariable("ANTHROPIC_API_KEY")));
}

/// <summary>
/// Відповідає на повідомлення користувачів: обирає модель (ModelRouter) і викликає Claude.
/// Без доступу до API працює в демо-режимі (заглушка, але вибір моделі видно).
/// ДАЛІ: стрімінг відповіді частинами (подія "message/delta").
/// </summary>
public class AssistantWorker(
    AssistantQueue queue,
    IServiceScopeFactory scopes,
    ChatBroadcaster broadcaster,
    TimeProvider clock,
    Microsoft.Extensions.Options.IOptions<AssistantOptions> options,
    ILogger<AssistantWorker> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        log.LogInformation("Assistant provider: {Provider}", options.Value.UseAnthropic ? "anthropic" : "demo");

        await foreach (var userMsg in queue.ReadAll(ct))
        {
            try
            {
                await Reply(userMsg);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                log.LogError(ex, "Assistant reply failed for message {MessageId}", userMsg.Id);
            }
        }
    }

    async Task Reply(MessageDto userMsg)
    {
        using var scope = scopes.CreateScope();
        var sp = scope.ServiceProvider;
        var db = sp.GetRequiredService<ChatDbContext>();
        var access = sp.GetRequiredService<Access>();
        var router = sp.GetRequiredService<ModelRouter>();

        var chat = await access.LoadChat(userMsg.ChatId);
        if (chat is null) return; // чат могли видалити

        var history = await db.Messages.AsNoTracking()
            .Where(m => m.ChatId == chat.Id)
            .OrderBy(m => m.CreatedAt)
            .ToListAsync();
        var previousModel = history.LastOrDefault(m => m.Role == "assistant" && AiModels.Tier(m.Model) >= 0)?.Model;

        var useApi = options.Value.UseAnthropic;
        var route = await router.Route(chat.Model, userMsg.Text, previousModel, useClassifier: useApi);
        log.LogInformation("Chat {ChatId}: {Model} / effort {Effort} ({Reason})", chat.Id, route.Model, route.Effort, route.Reason);

        AssistantReply reply;
        if (!useApi)
        {
            await Task.Delay(500);
            reply = new($"Демо-відповідь. Обрана модель: {route.Model}, глибина: {route.Effort} ({route.Reason}).\n" +
                        "Щоб отримувати справжні відповіді, задайте ANTHROPIC_API_KEY для бекенду.", route.Model);
        }
        else
        {
            try
            {
                var names = await db.Users.AsNoTracking().ToDictionaryAsync(u => u.Id, u => u.Name);
                reply = await sp.GetRequiredService<ClaudeChat>().Reply(route, history, names);
            }
            catch (Exception ex)
            {
                log.LogError(ex, "Claude call failed for chat {ChatId}", chat.Id);
                reply = new($"⚠️ Не вдалося отримати відповідь від моделі: {ex.Message}", route.Model);
            }
        }

        // Чат могли видалити, поки модель відповідала.
        chat = await access.LoadChat(userMsg.ChatId);
        if (chat is null) return;
        var project = await access.LoadProject(chat.ProjectId);

        var now = clock.GetUtcNow().ToUnixTimeMilliseconds();
        var message = new Message
        {
            Id = Guid.NewGuid().ToString(),
            ChatId = chat.Id,
            Role = "assistant",
            AuthorId = userMsg.AuthorId,
            Model = reply.Model,
            Text = reply.Text,
            CreatedAt = now,
        };
        db.Messages.Add(message);
        chat.UpdatedAt = now;
        await db.SaveChangesAsync();

        await broadcaster.Send(new ApplyResult(
            new MessageAdded(MessageDto.From(message)), Access.ChatViewers(chat, project), []));
    }
}
