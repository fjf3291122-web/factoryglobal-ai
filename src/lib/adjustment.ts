// EXPORTS: withAdjustment, ADJUSTMENT_HEADER

const ADJUSTMENT_HEADER = `# 委托方的修改要求（优先级最高，必须逐条满足）
以下是委托方对产出的具体要求或上一版不满意之处。本次生成必须逐条满足；与前面任何规范条文或默认偏好冲突时，以这里为准。
唯一不能突破的底线：不得编造事实——不写没有依据的数字、认证、客户名与承诺；做不到就写进待确认清单，不要编一个看起来对的。`;

/**
 * 把「我的修改要求」拼接到提示词末尾。
 * 所有板块共用这一个入口，保证"用户要求 > 规范默认值 > 模型偏好"的优先级。
 */
export function withAdjustment(prompt: string, adjustment?: string): string {
  const text = (adjustment || '').trim();
  if (!text) return prompt;
  return `${prompt}\n\n${ADJUSTMENT_HEADER}\n\n${text}`;
}
