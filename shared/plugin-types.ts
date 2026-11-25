// ---- plugin:video_cover_generation_1 ----
// ============================================================
// 插件 video_cover_generation_1 (视频封面生成) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export type VideoCoverGenerationOneInput = {
  /** 视频选题或内容描述 */
  video_topic: string;
  /** 目标发布平台（如抖音、B站、小红书、视频号等） */
  target_platform: string;
};

/**
 * const input: VideoCoverGenerationOneInput = { video_topic, target_platform };
 * capabilityClient.load('video_cover_generation_1').callStream<VideoCoverGenerationOneOutput>('textGenerate', input)
 * 每个 chunk 就是下面这个扁平对象，字段名与 VideoCoverGenerationOneOutput 一致，外面没有 data / choices / message 包装：
 *   {"content":"示例文本","response":"示例文本"}
 * 返回值可能是 AsyncIterable<chunk>，也可能是 { output: AsyncIterable<chunk> }，取流前先归一化。
 * 逐段累加：
 *   for await (const chunk of stream) { result += chunk.content ?? ''; }
 */
export type VideoCoverGenerationOneOutput = {
  content: string;
  response?: string;
};
// ---- end:video_cover_generation_1 ----

// ---- plugin:editing_script_generator_1 ----
// ============================================================
// 插件 editing_script_generator_1 (剪辑脚本生成) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export type EditingScriptGeneratorOneInput = {
  /** 额外的剪辑要求或偏好（可选） */
  additional_requirements?: string;
  /** 拍摄脚本或素材描述内容 */
  source_material: string;
  /** 目标视频时长（如30秒、2分钟、5分钟等） */
  video_duration: string;
  /** 视频风格（如vlog、宣传片、短视频、纪录片、教程等） */
  video_style: string;
};

/**
 * const input: EditingScriptGeneratorOneInput = { additional_requirements, source_material, video_duration, ... };
 * capabilityClient.load('editing_script_generator_1').callStream<EditingScriptGeneratorOneOutput>('textGenerate', input)
 * 每个 chunk 就是下面这个扁平对象，字段名与 EditingScriptGeneratorOneOutput 一致，外面没有 data / choices / message 包装：
 *   {"content":"示例文本","response":"示例文本"}
 * 返回值可能是 AsyncIterable<chunk>，也可能是 { output: AsyncIterable<chunk> }，取流前先归一化。
 * 逐段累加：
 *   for await (const chunk of stream) { result += chunk.content ?? ''; }
 */
export type EditingScriptGeneratorOneOutput = {
  content: string;
  response?: string;
};
// ---- end:editing_script_generator_1 ----

// ---- plugin:market_research_report_factory_overseas_1 ----
// ============================================================
// 插件 market_research_report_factory_overseas_1 (市场调研报告生成) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export type MarketResearchReportFactoryOverseasOneInput = {
  /** 公司产能规模及生产能力 */
  production_capacity?: string;
  /** 公司拥有的资质认证（如CE、FDA、ISO等） */
  certifications?: string;
  /** 公司过往成功案例及合作客户 */
  success_cases?: string;
  /** 公司核心团队及出海相关经验 */
  team_intro?: string;
  /** 目标出海市场/区域（如北美、欧洲、东南亚等） */
  target_market: string;
  /** 公司名称 */
  company_name: string;
  /** 公司主营产品及品类 */
  company_products: string;
};

/**
 * const input: MarketResearchReportFactoryOverseasOneInput = { production_capacity, certifications, success_cases, ... };
 * capabilityClient.load('market_research_report_factory_overseas_1').callStream<MarketResearchReportFactoryOverseasOneOutput>('textGenerate', input)
 * 每个 chunk 就是下面这个扁平对象，字段名与 MarketResearchReportFactoryOverseasOneOutput 一致，外面没有 data / choices / message 包装：
 *   {"content":"示例文本","response":"示例文本"}
 * 返回值可能是 AsyncIterable<chunk>，也可能是 { output: AsyncIterable<chunk> }，取流前先归一化。
 * 逐段累加：
 *   for await (const chunk of stream) { result += chunk.content ?? ''; }
 */
export type MarketResearchReportFactoryOverseasOneOutput = {
  content: string;
  response?: string;
};
// ---- end:market_research_report_factory_overseas_1 ----

// ---- plugin:shooting_script_generator_1 ----
// ============================================================
// 插件 shooting_script_generator_1 (拍摄脚本生成) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export type ShootingScriptGeneratorOneInput = {
  /** 视频选题或主题内容 */
  topic: string;
  /** 目标平台（TikTok/Instagram Reels/LinkedIn/Facebook/YouTube） */
  target_platform: string;
  /** 目标市场（如北美、东南亚、欧洲等） */
  target_market: string;
};

/**
 * const input: ShootingScriptGeneratorOneInput = { topic, target_platform, target_market };
 * capabilityClient.load('shooting_script_generator_1').callStream<ShootingScriptGeneratorOneOutput>('textGenerate', input)
 * 每个 chunk 就是下面这个扁平对象，字段名与 ShootingScriptGeneratorOneOutput 一致，外面没有 data / choices / message 包装：
 *   {"content":"示例文本","response":"示例文本"}
 * 返回值可能是 AsyncIterable<chunk>，也可能是 { output: AsyncIterable<chunk> }，取流前先归一化。
 * 逐段累加：
 *   for await (const chunk of stream) { result += chunk.content ?? ''; }
 */
export type ShootingScriptGeneratorOneOutput = {
  content: string;
  response?: string;
};
// ---- end:shooting_script_generator_1 ----

// ---- plugin:multilingual_localization_translation_1 ----
// ============================================================
// 插件 multilingual_localization_translation_1 (多语言本地化翻译) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export type MultilingualLocalizationTranslationOneInput = {
  /** 目标语言，支持：英语(en)、简体中文(zh-CN)、繁体中文(zh-TW)、西班牙语(es)、阿拉伯语(ar)、印地语(hi)、葡萄牙语(pt)、孟加拉语(bn)、日语(ja)、韩语(ko)、俄语(ru)、德语(de) */
  target_language: string;
  /** 待翻译的原文内容 */
  source_content: string;
};

/**
 * const input: MultilingualLocalizationTranslationOneInput = { target_language, source_content };
 * capabilityClient.load('multilingual_localization_translation_1').callStream<MultilingualLocalizationTranslationOneOutput>('translate', input)
 * 每个 chunk 就是下面这个扁平对象，字段名与 MultilingualLocalizationTranslationOneOutput 一致，外面没有 data / choices / message 包装：
 *   {"translation":"示例文本"}
 * 返回值可能是 AsyncIterable<chunk>，也可能是 { output: AsyncIterable<chunk> }，取流前先归一化。
 * 逐段累加：
 *   for await (const chunk of stream) { result += chunk.translation ?? ''; }
 */
export type MultilingualLocalizationTranslationOneOutput = {
  translation: string;
};
// ---- end:multilingual_localization_translation_1 ----