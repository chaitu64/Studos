import { Redirect } from 'expo-router';
import { useAuth } from '@/context/AuthContext';

export default function AddPortfolioWorkRoute() {
  const { session } = useAuth();
  if (!session) return <Redirect href="/login" />;
  return <Redirect href={{ pathname: '/create', params: { type: 'project' } } as never} />;
}
