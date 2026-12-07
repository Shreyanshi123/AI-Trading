from google import genai
from google.genai import types
from app.config import settings
from app.schemas.trade import MarketSnapshotInput, TradeDecisionOutput

class StructuredDecisionEngine:
    def __init__(self):
        # Explicitly pass the validated key from our central config
        self.client = genai.Client(api_key=settings.GEMINI_API_KEY)
        self.model = settings.DEFAULT_MODEL

    def evaluate_snapshot(self, snapshot: MarketSnapshotInput) -> TradeDecisionOutput:
        system_instruction = (
            "You are an institutional quantitative trading analyst. "
            "Analyze the structured market snapshot objectively. Avoid retail hype. "
            "Prioritize capital preservation and disciplined risk management."
        )

        # Convert the validated input object into a clean JSON string for the prompt
        prompt = f"Evaluate this market snapshot and output a trade decision:\n{snapshot.model_dump_json(indent=2)}"

        response = self.client.models.generate_content(
            model=self.model,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=settings.DEFAULT_TEMPERATURE,
                response_mime_type="application/json",
                response_schema=TradeDecisionOutput,
            ),
        )

        return TradeDecisionOutput.model_validate_json(response.text)