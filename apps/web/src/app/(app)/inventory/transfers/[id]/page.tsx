import { demoParams } from '@/lib/demo-params';
import View from './view';

/** The static live demo pre-renders every record in its snapshot; the server build stays fully dynamic. */
export const generateStaticParams = () => demoParams('/inventory/transfers');

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <View params={params} />;
}
