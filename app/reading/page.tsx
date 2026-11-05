import type { Metadata } from 'next';
import ReadingView from '@/components/ReadingView';
import { loadReading } from '@/lib/reading';

// 与首页一致：数据来自仓库内的 JSON 快照，构建期一次性读取并静态化。
export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: 'WaytoAGI 精选 · AI 情报站',
  description: 'WaytoAGI（通往 AGI 之路）知识库「近 7 日更新日志」的文章清单，一天一期，与厂商更新序列分开呈现。',
};

export default function Page() {
  return <ReadingView feed={loadReading()} />;
}
