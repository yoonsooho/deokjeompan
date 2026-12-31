import { Header } from '../../../components/site-shell';
import { MissingTier } from './missing-tier';

export default function TierNotFound() {
  return <>
    <Header current="quiz" />
    <MissingTier title="지워졌거나 없는 티어표예요." />
  </>;
}
