import type { Metadata } from 'next';
import TrendingView from '@/components/TrendingView';
import { loadTrending } from '@/lib/trending';

// 与首页一致：数据来自仓库内的 JSON 快照，构建期一次性读取并静态化。
export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: 'GitHub 热榜 · AI 情报站',
  description: '近期 star 涨得最快的开源项目，按日榜 / 周榜排名，一天一期。',
};

export default function Page() {
  return <TrendingView feed={loadTrending()} />;
}
