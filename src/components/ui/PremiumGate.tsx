import { Crown } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from './Button';
import { ROUTES } from '../../routes';

/** Full-page lock shown to free users. Reuse for any premium-only screen. */
export default function PremiumGate({ title }: { title: string }) {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-dark-950 flex flex-col items-center justify-center px-6 pb-24 text-center">
      <div className="w-14 h-14 rounded-2xl bg-dark-800 border border-white/5 flex items-center justify-center mb-4">
        <Crown size={26} className="text-yellow-400" />
      </div>
      <h1 className="text-xl font-display font-bold text-white mb-2">{title} is a Premium feature</h1>
      <p className="text-sm font-body text-dark-400 mb-6 max-w-xs">
        Start your 7-day free trial to try it, or upgrade for ₦999 a month.
      </p>
      <div className="w-full max-w-xs space-y-3">
        <Button fullWidth onClick={() => navigate(ROUTES.app.premium)}>See Premium</Button>
        <Button fullWidth variant="secondary" onClick={() => navigate(ROUTES.app.more)}>Back</Button>
      </div>
    </div>
  );
}
