namespace Plastchim.Api.Assistant;

/// <summary>Каталог моделей. Ті самі id використовує фронтенд (lib/chat/types.ts → MODELS).</summary>
public static class AiModels
{
    public const string Auto = "auto";
    public const string Haiku = "claude-haiku-5-5";
    public const string Sonnet = "claude-sonnet-5-5";
    public const string Opus = "claude-opus-5-5";

    /// <summary>Що користувач може обрати в чаті. GPT / Gemini з'являться, коли підключимо їхні API.</summary>
    public static readonly string[] Selectable = [Auto, Haiku, Sonnet, Opus];

    public static bool IsSelectable(string? model) => model is not null && Selectable.Contains(model);

    /// <summary>Рівень моделі: 0 — Haiku, 1 — Sonnet, 2 — Opus; -1 — невідомо.</summary>
    public static int Tier(string? model) => model switch
    {
        Haiku => 0,
        Sonnet => 1,
        Opus => 2,
        _ => -1,
    };

    public static string ByTier(int tier) => tier switch
    {
        <= 0 => Haiku,
        1 => Sonnet,
        _ => Opus,
    };

    /// <summary>Глибина роздумів за рівнем: прості запити — швидко й дешево, складні — ретельно.</summary>
    public static string EffortForTier(int tier) => tier switch
    {
        <= 0 => "low",
        1 => "medium",
        _ => "high",
    };
}
