/** @type {import('next').NextConfig} */
const nextConfig = {
  // 情报站数据以 JSON 形式存放在仓库的 data/ 目录下，随仓库一起部署。
  // 这里显式声明追踪范围，保证即使将来改成动态渲染，函数产物里也带上数据文件。
  outputFileTracingIncludes: {
    '/**': ['./data/**/*.json'],
  },
  experimental: {
    agentUpgrade: 'security',
  },
};

export default nextConfig;
