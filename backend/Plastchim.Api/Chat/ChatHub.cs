using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace Plastchim.Api.Chat;

/// <summary>
/// SignalR-хаб чату.
///  Клієнт → сервер: GetSnapshot(), Publish(event)
///  Сервер → клієнт: "event" (ChatEvent), "resync" (перезавантажити дані)
/// </summary>
[Authorize] // JWT з cookie або Bearer (див. Auth/JwtAuth.cs); Context.UserIdentifier = claim "sub"
public class ChatHub(ChatService chats, ChatBroadcaster broadcaster, AssistantQueue assistant) : Hub
{
    public static string UserGroup(string userId) => $"user:{userId}";

    string Me => Context.UserIdentifier!;

    public override async Task OnConnectedAsync()
    {
        // Кожне з'єднання (вкладка, пристрій) — у групі свого користувача.
        await Groups.AddToGroupAsync(Context.ConnectionId, UserGroup(Me));
        await base.OnConnectedAsync();
    }

    public Task<ChatDataDto> GetSnapshot() => chats.Snapshot(Me);

    public async Task Publish(ChatEvent e)
    {
        ApplyResult result;
        try
        {
            result = await chats.Apply(Me, e);
        }
        catch (ChatRuleException ex)
        {
            // Текст помилки потрапить до клієнта; клієнт перезавантажить дані.
            throw new HubException(ex.Message);
        }

        await broadcaster.Send(result);
        if (result.AskAssistant is not null) assistant.Enqueue(result.AskAssistant);
    }
}

/// <summary>Розсилка результату застосування події по групах користувачів.</summary>
public class ChatBroadcaster(IHubContext<ChatHub> hub)
{
    public async Task Send(ApplyResult r)
    {
        var notify = r.Notify.Except(r.Resync).Select(ChatHub.UserGroup).ToList();
        if (notify.Count > 0) await hub.Clients.Groups(notify).SendAsync("event", r.Event);

        var resync = r.Resync.Select(ChatHub.UserGroup).ToList();
        if (resync.Count > 0) await hub.Clients.Groups(resync).SendAsync("resync");
    }
}
