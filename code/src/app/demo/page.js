import IslandGame from "../../components/IslandGame";

export const metadata = {
  icons: {icon: '/water-preview/icon.svg'},
  title: '试玩无名岛 · Unnamed Island Demo',
  description: '无需登录的无名岛临时试玩；刷新页面会重置进度。',
};

export default function DemoPage() {
  return <IslandGame isDemo />;
}
