using Anthropic;
using Anthropic.Models.Beta.Messages;
using Plastchim.Api.Data;

namespace Plastchim.Api.Assistant;

public record AssistantReply(string Text, string Model);

/// <summary>Виклик Claude для відповіді в чаті.</summary>
public class ClaudeChat(AnthropicClient client)
{
    const string SystemPrompt = """
        Ти — корпоративний асистент компанії Plastchim (виробництво полімерної плівки).
        Відповідай українською, якщо користувач не пише іншою мовою. Пиши по суті й структуровано.
        Чат може бути спільним: повідомлення користувачів мають префікс з іменем автора в квадратних дужках.
        Доступу до SAP, OLAP-кубів чи внутрішніх баз у тебе поки немає — не вигадуй конкретних
        залишків, планів чи цифр компанії; якщо їх питають, так і скажи.
        """;

    const int MaxHistory = 40;

    public async Task<AssistantReply> Reply(RouteDecision route, IReadOnlyList<Message> history, IReadOnlyDictionary<string, string> userNames)
    {
        var isHaiku = route.Model == AiModels.Haiku;

        var response = await client.Beta.Messages.Create(new MessageCreateParams
        {
            Model = route.Model,
            MaxTokens = 16000,
            OutputConfig = new BetaOutputConfig { Effort = ToEffort(route.Effort) },
            System = SystemPrompt,
            Messages = BuildMessages(history, userNames),
            // Якщо модель відмовиться відповідати, сервер Anthropic сам повторить запит
            // іншою моделлю. Для Haiku серверного fallback немає.
            Betas = isHaiku ? null : ["server-side-fallback-2026-07-01"],
            Fallbacks = isHaiku ? (BetaFallbacksParam?)null : new Default(),
        });

        if (response.StopReason == "refusal")
            return new("Модель відмовилась відповідати на цей запит. Спробуйте переформулювати його.", route.Model);

        var text = string.Join("\n\n", response.Content
            .Select(b => b.Value).OfType<BetaTextBlock>().Select(t => t.Text));
        if (response.StopReason == "max_tokens") text += "\n\n_(відповідь обрізано через ліміт довжини)_";

        return new(string.IsNullOrWhiteSpace(text) ? "(порожня відповідь)" : text, route.Model);
    }

    /// <summary>
    /// Історія чату → повідомлення для API. Кілька повідомлень користувачів поспіль
    /// (спільний чат) склеюються в одне, з іменем автора.
    /// </summary>
    static List<BetaMessageParam> BuildMessages(IReadOnlyList<Message> history, IReadOnlyDictionary<string, string> userNames)
    {
        var result = new List<BetaMessageParam>();
        var pendingUser = new List<string>();

        void FlushUser()
        {
            if (pendingUser.Count == 0) return;
            result.Add(new BetaUserMessageParam { Content = string.Join("\n\n", pendingUser) });
            pendingUser.Clear();
        }

        foreach (var m in history.TakeLast(MaxHistory))
        {
            if (m.Role == "user")
            {
                var name = userNames.GetValueOrDefault(m.AuthorId, m.AuthorId);
                pendingUser.Add($"[{name}]: {m.Text}");
            }
            else if (result.Count > 0 || pendingUser.Count > 0) // історія має починатися з користувача
            {
                FlushUser();
                result.Add(new BetaAssistantMessageParam { Content = m.Text });
            }
        }
        FlushUser();
        return result;
    }

    static Effort ToEffort(string effort) => effort switch
    {
        "low" => Effort.Low,
        "high" => Effort.High,
        _ => Effort.Medium,
    };
}
