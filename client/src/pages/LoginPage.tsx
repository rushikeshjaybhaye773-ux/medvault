import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  Lock,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { Button } from '@/components/ui/Button';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user = await login(identifier, password, rememberMe);
      if (user.mustChangePassword) {
        navigate('/first-login-password');
      } else {
        navigate('/dashboard');
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.error || 'Unable to sign in. Please verify your credentials.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col lg:flex-row bg-background text-foreground">
      {/* Left Visual Panel */}
      <div className="relative hidden lg:flex lg:w-1/2 flex-col justify-between overflow-hidden bg-[#020617] p-12 text-white">
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, #3B82F6 0%, transparent 45%), radial-gradient(circle at 80% 80%, #06B6D4 0%, transparent 45%)',
          }}
        />
        <div
          className="absolute inset-0 opacity-10"
          style={{
            backgroundImage:
              'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 shadow-lg shadow-blue-600/30">
            <Stethoscope className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">MedVault</h1>
            <p className="text-xs text-blue-300">Private MD Learning Portal</p>
          </div>
        </div>

        <div className="relative z-10 my-auto max-w-lg space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1.5 text-xs font-medium text-blue-300">
            <ShieldCheck className="h-4 w-4" />
            Invite-Only Postgraduate Medical Education
          </div>
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight">
            Your Private Medical Learning Space.
          </h2>
          <p className="text-base leading-relaxed text-slate-300">
            Learn, Share, Collaborate Securely. Access high-yield MD clinical lectures,
            de-identified medical imaging, pathology slides, and revision notes in a private,
            encrypted environment.
          </p>

          <div className="grid grid-cols-3 gap-4 pt-4">
            <div className="rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
              <p className="text-lg font-bold text-blue-400">Encrypted</p>
              <p className="text-xs text-slate-400">Private Cloud Storage</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
              <p className="text-lg font-bold text-cyan-400">Granular</p>
              <p className="text-xs text-slate-400">Role & Subject Access</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
              <p className="text-lg font-bold text-emerald-400">MD Prep</p>
              <p className="text-xs text-slate-400">14+ Core Specialties</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400">
          <span>© {new Date().getFullYear()} MedVault Portal</span>
          <span>Authorized Medical Personnel & MD Students Only</span>
        </div>
      </div>

      {/* Right Login Form Panel */}
      <div className="flex flex-1 flex-col justify-between p-6 sm:p-12">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Stethoscope className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold">MedVault</span>
          </div>
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>

        <div className="mx-auto w-full max-w-md space-y-8 my-auto py-8">
          <div className="space-y-2 text-center lg:text-left">
            <div className="mx-auto lg:mx-0 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Stethoscope className="h-6 w-6" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight">Sign in to MedVault</h2>
            <p className="text-sm text-muted-foreground">
              Enter your administrator-issued credentials to access the portal.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-sm text-destructive"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <label htmlFor="identifier" className="text-sm font-medium">
                Username or Email
              </label>
              <input
                id="identifier"
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="dr.sharma or sharmamd@hospital.org"
                className="h-11 w-full rounded-xl border border-input bg-card px-4 text-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="password" className="text-sm font-medium">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="h-11 w-full rounded-xl border border-input bg-card pl-4 pr-11 text-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-sm">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-input text-primary focus:ring-primary"
                />
                <span className="text-muted-foreground">Remember me</span>
              </label>

              <button
                type="button"
                onClick={() => setShowForgotHelp(!showForgotHelp)}
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                Forgot password?
              </button>
            </div>

            {showForgotHelp && (
              <div className="rounded-xl border border-border bg-muted/50 p-3.5 text-xs text-muted-foreground">
                MedVault is a private invite-only portal. Please contact your Portal Administrator
                or Super Admin to issue a temporary password reset.
              </div>
            )}

            <Button type="submit" disabled={loading} className="h-11 w-full text-sm font-semibold">
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Verifying credentials...
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" />
                  Sign In Securely
                </>
              )}
            </Button>
          </form>

          <p className="text-center text-xs text-muted-foreground">
            Private platform — public registration is disabled.
          </p>
        </div>

        <div className="text-center text-xs text-muted-foreground lg:text-left">
          Protected by JWT HTTP-Only Session Rotation & RBAC
        </div>
      </div>
    </div>
  );
}
