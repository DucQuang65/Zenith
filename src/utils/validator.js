import Joi from 'joi';

/**
 * AI Request Schema
 * Validates the structure of AI generation requests.
 */
export const aiRequestSchema = Joi.object({
  task: Joi.string().required().pattern(/^[A-Z_]+\.[A-Z_]+$/).messages({
    'string.pattern.base': 'Task must be in format PIPELINE_NAME.STAGE_NAME (e.g. QA_PIPELINE.RESEARCH_STAGE)'
  }),
  messages: Joi.array().items(
    Joi.object({
      role: Joi.string().valid('user', 'assistant', 'system').required(),
      content: Joi.string().required()
    })
  ).min(1).required(),
  options: Joi.object({
    model: Joi.string().optional(),
    temperature: Joi.number().min(0).max(2).optional(),
    maxTokens: Joi.number().positive().optional(),
    byok: Joi.object({
      provider: Joi.string().valid('anthropic', 'gemini', 'openrouter').required(),
      apiKey: Joi.string().required()
    }).optional()
  }).optional()
});

/**
 * Validate AI Request
 * @param {object} data - The data to validate
 * @throws {Error} if validation fails
 */
export const validateAIRequest = (data) => {
  const { error, value } = aiRequestSchema.validate(data, { abortEarly: false });
  if (error) {
    const message = error.details.map(d => d.message).join(', ');
    throw new Error(`Validation Error: ${message}`);
  }
  return value;
};
