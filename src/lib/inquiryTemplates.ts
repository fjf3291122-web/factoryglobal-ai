import { listAssetItems, type IAssetItem } from './assetItems';

export const INQUIRY_TEMPLATE_VARIANTS = [
  'v_en_formal', 'v_en_casual', 'v_en_urgent',
  'v_es_formal', 'v_es_casual', 'v_es_urgent',
  'v_ar_formal', 'v_ar_casual', 'v_ar_urgent',
  'v_ru_formal', 'v_ru_casual', 'v_ru_urgent',
] as const;

export type InquiryTemplateVariant = (typeof INQUIRY_TEMPLATE_VARIANTS)[number];

export interface InquiryReplyTemplate {
  id: string;
  audience: string;
  scene: string;
  zh: string;
  variants: Partial<Record<InquiryTemplateVariant, string>>;
}

/** Only use current saved templates explicitly intended for overseas inquiry replies. */
export function selectInquiryReplyTemplates(items: readonly IAssetItem[]): InquiryReplyTemplate[] {
  return items.flatMap((item): InquiryReplyTemplate[] => {
    const fields = item.fields;
    if (item.section !== 'scripts' || !fields.audience?.includes('海外客户') || !fields.scene?.includes('询盘回复')) return [];
    const variants: InquiryReplyTemplate['variants'] = {};
    for (const key of INQUIRY_TEMPLATE_VARIANTS) {
      const value = fields[key]?.trim();
      if (value) variants[key] = value;
    }
    const template = {
      id: item.id,
      audience: fields.audience.trim(),
      scene: fields.scene.trim(),
      zh: fields.zh?.trim() ?? '',
      variants,
    };
    return template.zh || Object.keys(variants).length ? [template] : [];
  });
}

/** Read on every extraction so edits to the asset library take effect immediately. */
export function loadInquiryReplyTemplates(): InquiryReplyTemplate[] {
  return selectInquiryReplyTemplates(listAssetItems('scripts'));
}
