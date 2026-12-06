using Anthropic;
using Anthropic.Models.Messages;

namespace Plastchim.Api.Assistant;

/// <summary>Яку модель і з якою глибиною роздумів використати для відповіді.</summary>
public record RouteDecision(string Model, string Effort, string Reason);

/// <summary>
/// Режим «Авто»: обирає Haiku / Sonnet / Opus під складність запиту.
///  1) прості правила (дуже короткий / дуже довгий запит) — без жодного виклику API;
///  2) інакше — дешева оцінка складності через Haiku;
///  3) у межах одного чату модель лише підвищується, не знижується:
///     перемикання моделі скидає кеш промпта, тож «стрибати» вниз невигідно.
/// </summary>
public class ModelRouter(IServiceProvider services, ILogger<ModelRouter> log)
{
    const string ClassifierPrompt = """
        Оціни складність запиту користувача до корпоративного асистента компанії-виробника плівки.
        simple — привітання, подяка, коротка довідка, переклад, просте питання з однозначною відповіддю.
        medium — типова робоча задача: лист, пояснення, короткий аналіз, редагування тексту.
        complex — багатокроковий аналіз, розрахунки, планування, звіти, код, порівняння даних.
        Відповідай одним словом: simple, medium або complex.
        """;

    /// <param name="chatModel">Модель, обрана в чаті ("auto" або конкретна).</param>
    /// <param name="text">Останнє повідомлення користувача.</param>
    /// <param name="previousModel">Модель попередньої відповіді в цьому чаті (для режиму «Авто»).</param>
    /// <param name="useClassifier">false — лише правила (демо-режим без доступу до API).</param>
    public async Task<RouteDecision> Route(string chatModel, string text, string? previousModel, bool useClassifier)
    {
        // Ручний вибір користувача завжди має пріоритет.
        if (chatModel != AiModels.Auto)
        {
            var tier = Math.Max(AiModels.Tier(chatModel), 0);
            return new(chatModel, AiModels.EffortForTier(tier), "обрано вручну");
        }

        var (classified, reason) = await Classify(text, useClassifier);
        var finalTier = Math.Max(classified, AiModels.Tier(previousModel));
        if (finalTier > classified) reason += $", не нижче попередньої моделі ({previousModel})";

        return new(AiModels.ByTier(finalTier), AiModels.EffortForTier(finalTier), reason);
    }

    async Task<(int Tier, string Reason)> Classify(string text, bool useClassifier)
    {
        var length = text.Trim().Length;
        if (length <= 25) return (0, "короткий запит");
        if (length > 6000) return (2, "дуже довгий запит");
        if (!useClassifier) return (1, "демо: без оцінки складності");

        try
        {
            var client = services.GetRequiredService<AnthropicClient>();
            var response = await client.Messages.Create(new MessageCreateParams
            {
                Model = AiModels.Haiku,
                MaxTokens = 16,
                Thinking = new ThinkingConfigDisabled(),
                OutputConfig = new OutputConfig { Effort = Effort.Low },
                System = ClassifierPrompt,
                Messages = [new UserMessageParam { Content = text }],
            });

            var word = response.Content.Select(b => b.Value).OfType<TextBlock>()
                .FirstOrDefault()?.Text.Trim().TrimEnd('.').ToLowerInvariant();

            return word switch
            {
                "simple" => (0, "оцінка: простий"),
                "complex" => (2, "оцінка: складний"),
                "medium" => (1, "оцінка: середній"),
                _ => (1, $"оцінка нерозпізнана ({word}) — середній"),
            };
        }
        catch (Exception ex)
        {
            // Оцінка — допоміжний крок: якщо вона не вдалась, відповідаємо середньою моделлю.
            log.LogWarning(ex, "Complexity classification failed, using Sonnet");
            return (1, "оцінка не вдалась — середній");
        }
    }
}
