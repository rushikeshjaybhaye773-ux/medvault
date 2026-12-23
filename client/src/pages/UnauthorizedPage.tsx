import { Link } from 'react-router-dom';
import { ShieldOff } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function UnauthorizedPage() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center p-6 text-center space-y-4">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
        <ShieldOff className="h-8 w-8" />
      </div>
      <h1 className="text-2xl font-bold">Unauthorized Access</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        You do not have permission to view this page or resource. If you believe this is an error,
        contact your Portal Administrator.
      </p>
      <Link to="/dashboard">
        <Button>Return to Dashboard</Button>
      </Link>
    </div>
  );
}
