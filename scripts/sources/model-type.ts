/**
 * 模型类型分类 —— 官方源和媒体源共用的一套打标规则。
 *
 * 单独成一个模块是因为 media.ts 也要打标，而 models.ts 已经 import 了 media.ts，
 * 直接互相引用会绕成循环依赖。
 *
 * 两档严格度：
 *   · `classifyModelType`      官方源用。官方发的每一条都跟自家模型有关，
 *                              猜不出具体类型时兜底成「大语言模型」是安全的。
 *   · `classifyMediaModelType` 媒体源用。媒体标题里大半是融资 / 诉讼 / 人事 / 观点，
 *                              一律兜底成「大语言模型」会让这个筛选维度彻底失真，
 *                              所以要求「发布动作 + 具体模型信号」同时命中，否则不打标。
 *                              没标签的条目只在「全部」下出现，不参与类型筛选。
 */

/**
 * 按标题/摘要猜模型类型，优先级：世界模型 > 多模态 > 大语言模型。
 * 只在标题和摘要里找，不去翻正文——正文里的「视频」可能只是举例，容易误判。
 */
export function classifyModelType(title: string, summary = ''): string[] {
  const t = `${title} ${summary}`.toLowerCase();
  if (
    /世界模型|world\s*model|spatial intelligence|空间智能|world\s*labs|genie|世界生成|三维世界|3d 世界/.test(
      t,
    )
  ) {
    return ['world'];
  }
  if (
    /多模态|multimodal|omni|vision|visual|视觉|图像|图片|画质|video|视频|语音|音频|audio|speech|音乐|music|vlm|tts|文生图|图像生成|text-to-image|image generation/.test(
      t,
    )
  ) {
    return ['multimodal'];
  }
  return ['llm'];
}

/** 媒体标题里必须有「发布动作」，否则多半是评论 / 商业动态 */
const MEDIA_RELEASE_SIGNAL =
  /发布|推出|上线|开源|开放|亮相|面世|问世|升级|迭代|放出|释出|官宣|release|launch|unveil|introduc|announc|open.?sourc|roll.?out|debut|now available/i;

/**
 * 还必须带具体模型信号：模型名 + 版本号，或明确指向模型的措辞。
 * 只出现公司名 / 产品名（Claude Code、ChatGPT Pro）不算——那是产品动态，不是模型发版。
 */
const MEDIA_MODEL_SIGNAL =
  /gpt-?\d|chatgpt\s*-?\d|claude\s*(\d|opus|sonnet|haiku)|gemini\s*\d|gemma\s*\d|qwen\s*-?\d|glm\s*-?\d|kimi\s*k\d|\bm\d(\.\d+)?\b|llama\s*\d|grok\s*\d|mistral\s*(large|medium|small|\d)|deepseek[- ]?(v|r)\d|ernie\s*\d|hunyuan\s*[\w.]*\d|doubao\s*\d|\bseed\s*\d|world\s*model|世界模型|空间智能|基座模型|新模型|旗舰模型|模型权重|大模型/i;

/** 传闻 / 预告不算发布 */
const MEDIA_RUMOR_SIGNAL = /未发布|尚未发布|传闻|或将|即将|计划于|据称|爆料|曝光|rumou?r|reportedly|leak/i;

/**
 * 媒体条目的模型类型。命中不了就返回空数组（不打标），
 * 宁可少标也不要乱标——标错了这个筛选就没法信了。
 */
export function classifyMediaModelType(title: string, summary = ''): string[] {
  if (MEDIA_RUMOR_SIGNAL.test(title)) return [];
  if (!MEDIA_RELEASE_SIGNAL.test(title)) return [];
  if (!MEDIA_MODEL_SIGNAL.test(title)) return [];
  return classifyModelType(title, summary);
}
