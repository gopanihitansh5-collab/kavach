import OpsClient from '@/components/OpsClient';

export const metadata = {
  title: 'Trust Operations Center · Kavach',
  description: 'Kavach Trust Operations Center — the enterprise fraud-ops cockpit for a pre-payment trust layer. Review cases, inspect the Trust Council trace, resolve holds and ask the analyst copilot.',
};

export default function OpsPage() {
  return <OpsClient />;
}
