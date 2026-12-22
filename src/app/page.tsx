import { SolverDashboard } from '@/components/SolverDashboard';
import { SolverErrorBoundary } from '@/components/SolverErrorBoundary';

export default function Home() {
  return (
    <SolverErrorBoundary>
      <SolverDashboard />
    </SolverErrorBoundary>
  );
}
