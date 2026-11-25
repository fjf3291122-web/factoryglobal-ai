// EXPORTS: createInitialProject, createInitialAssets
import type { IProject, IAssetLibrary, IProjectModules } from '@/lib/types';

function createDefaultModules(): IProjectModules {
  return {
    marketResearch: {
      status: 'not_started',
      companyProfile: {
        companyInfo: '',
        catalog: '',
        catalogFiles: [],
        companyName: '',
        category: '',
        customerType: 'A',
        decisionQuestion: '',
        purposes: '',
        products: '',
        capacity: '',
        certifications: '',
        cases: '',
        team: '',
        targetMarket: '',
      },
      report: '',
      firstMeeting: '',
      meetingMinutes: '',
      reviewRevision: '',
      plan90days: '',
      currentStep: 1,
    },
    brandPositioning: {
      status: 'not_started',
      brief: {
        brandName: '',
        targetMarket: '',
        targetAudience: '',
        coreProducts: '',
        painPoints: '',
        differentiation: '',
        evidence: '',
        tone: '',
      },
      content: '',
    },
    shootingScript: {
      status: 'not_started',
      topic: '',
      platforms: [],
      targetMarket: '',
      content: '',
      scripts: [],
    },
    editingScript: {
      status: 'not_started',
      sourceType: 'manual',
      sourceDescription: '',
      videoDuration: '',
      videoStyle: '',
      content: '',
    },
    videoCover: {
      status: 'not_started',
      topic: '',
      platform: '',
      content: '',
      covers: [],
    },
    translation: {
      status: 'not_started',
      sourceContent: '',
      sourceLanguage: 'zh-CN',
      targetLanguages: [],
      translations: [],
    },
    accountSetup: {
      status: 'not_started',
      content: '',
    },
    reviewFeedback: {
      status: 'not_started',
      content: '',
    },
  };
}

export function createInitialProject(name: string): IProject {
  const now = Date.now();
  return {
    id: `proj_${now}_${Math.random().toString(36).slice(2, 8)}`,
    name,
    createdAt: now,
    updatedAt: now,
    modules: createDefaultModules(),
    auxiliary: { meetings: [], changes: [] },
  };
}

export function createInitialAssets(): IAssetLibrary {
  return {
    productSellingPoints: {
      id: 'productSellingPoints',
      name: '产品与卖点库',
      description: '工厂产品线、核心卖点、技术优势、差异化特点等',
      items: [],
      imported: false,
    },
    customerPersonas: {
      id: 'customerPersonas',
      name: '客户画像',
      description: 'B端采购商画像、C端消费者画像、决策链条、核心关注点',
      items: [],
      imported: false,
    },
    brandTone: {
      id: 'brandTone',
      name: '品牌调性说明',
      description: '品牌定位、视觉风格、语言风格、价值主张、品牌故事',
      items: [],
      imported: false,
    },
    historicalContent: {
      id: 'historicalContent',
      name: '历史优质内容',
      description: '过往高表现视频、爆款文案、成功案例复盘',
      items: [],
      imported: false,
    },
    scriptLibrary: {
      id: 'scriptLibrary',
      name: '话术库',
      description: '开场白、产品介绍、异议处理、逼单话术、跟进模板',
      items: [],
      imported: false,
    },
  };
}
