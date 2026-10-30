import NewsDashboard from '@/components/NewsDashboard';
import { loadFeed } from '@/lib/data';
import { loadHealth } from '@/lib/health';

// 数据来自仓库内的 JSON 快照，随每次部署一起更新；
// 因此这里在构建期一次性读取并静态化，页面打开即最快。
export const dynamic = 'force-static';

export default function Page() {
  const feed = loadFeed();
  const health = loadHealth();
  return <NewsDashboard feed={feed} health={health} />;
}
