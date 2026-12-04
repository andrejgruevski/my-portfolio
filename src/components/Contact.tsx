import { motion, useInView } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Send,
  Mail,
  MapPin,
  MessageSquare,
  Loader2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

const CONTACT_EMAIL = 'andrejgruevski1@gmail.com';
const PORTFOLIO_URL = 'https://andrejgruevski.github.io/my-portfolio/#contact';
const CONTACT_API_URL = import.meta.env.VITE_CONTACT_API_URL?.trim();
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim();
const USE_CONTACT_API = Boolean(CONTACT_API_URL);
const USE_TURNSTILE = USE_CONTACT_API && Boolean(TURNSTILE_SITE_KEY);
const TURNSTILE_SCRIPT_ID = 'cf-turnstile-script';
const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const TURNSTILE_SCRIPT_TIMEOUT_MS = 15_000;
const TURNSTILE_RENDER_TIMEOUT_MS = 45_000;
const TURNSTILE_INTERACTIVE_TIMEOUT_MS = 180_000;

type FieldName = 'name' | 'email' | 'subject' | 'message';
type FormErrors = Partial<Record<FieldName, string>>;
type SubmissionStatus = 'idle' | 'submitting' | 'success' | 'error' | 'mailto';
type TurnstileStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'verified'
  | 'expired'
  | 'error'
  | 'timeout'
  | 'unsupported'
  | 'load-error';

const TURNSTILE_FAILURE_STATUSES: TurnstileStatus[] = [
  'expired',
  'error',
  'timeout',
  'unsupported',
  'load-error',
];

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validate = (values: Record<FieldName, string>): FormErrors => {
  const errors: FormErrors = {};

  if (values.name.length < 2) {
    errors.name = 'Please enter your name.';
  } else if (values.name.length > 80) {
    errors.name = 'Please keep your name under 80 characters.';
  }
  if (!emailPattern.test(values.email)) {
    errors.email = 'Please enter a valid email address.';
  } else if (values.email.length > 254) {
    errors.email = 'Please enter a shorter email address.';
  }
  if (values.subject.length < 3) {
    errors.subject = 'Please add a subject.';
  } else if (values.subject.length > 150) {
    errors.subject = 'Please keep the subject under 150 characters.';
  }
  if (values.message.length < 10) {
    errors.message = 'Please write a message of at least 10 characters.';
  } else if (values.message.length > 3500) {
    errors.message = 'Please keep your message under 3,500 characters.';
  }

  return errors;
};

const inputClass = (hasError: boolean) =>
  `w-full px-4 py-3 rounded-xl bg-secondary border text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus:border-primary transition-all ${
    hasError ? 'border-destructive' : 'border-border'
  }`;

const detectInAppBrowser = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  const userAgent = navigator.userAgent || '';
  return /Instagram|FBAN|FBAV|FB_IAB|Messenger|TikTok|musical_ly|Line\/|Snapchat|Pinterest|LinkedInApp|WhatsApp|; wv\)/i.test(
    userAgent,
  );
};

const getTurnstileStatusMessage = (status: TurnstileStatus): string => {
  switch (status) {
    case 'loading':
      return 'Loading verification…';
    case 'ready':
      return 'Complete the verification challenge to enable sending.';
    case 'verified':
      return 'Verification complete. You can send your message.';
    case 'expired':
      return 'Verification expired. Please retry the challenge.';
    case 'timeout':
      return 'Verification timed out. Please retry the challenge.';
    case 'error':
      return 'Verification could not be completed. Please retry the challenge.';
    case 'unsupported':
      return 'Your browser could not run the verification challenge.';
    case 'load-error':
      return 'The verification challenge could not load.';
    default:
      return 'Complete the verification challenge to enable sending.';
  }
};

let turnstileScriptPromise: Promise<void> | null = null;

const loadTurnstileScript = (): Promise<void> => {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Turnstile is unavailable.'));
  }
  if (window.turnstile) {
    return Promise.resolve();
  }
  if (turnstileScriptPromise) {
    return turnstileScriptPromise;
  }

  // Remove a stale/failed script before loading a fresh one.
  document.getElementById(TURNSTILE_SCRIPT_ID)?.remove();

  turnstileScriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.id = TURNSTILE_SCRIPT_ID;
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;

    let settled = false;
    let timeoutId = 0;

    function cleanup() {
      script.removeEventListener('load', handleLoad);
      script.removeEventListener('error', handleError);
      window.clearTimeout(timeoutId);
    }

    function finish(error?: Error) {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) reject(error);
      else resolve();
    }

    function handleLoad() {
      if (window.turnstile) finish();
      else finish(new Error('Turnstile did not initialize.'));
    }

    function handleError() {
      finish(new Error('Turnstile script failed to load.'));
    }

    timeoutId = window.setTimeout(() => {
      finish(new Error('Turnstile script timed out.'));
    }, TURNSTILE_SCRIPT_TIMEOUT_MS);

    script.addEventListener('load', handleLoad);
    script.addEventListener('error', handleError);
    document.head.appendChild(script);
  }).finally(() => {
    turnstileScriptPromise = null;
  });

  return turnstileScriptPromise;
};

export const Contact = () => {
  const ref = useRef<HTMLElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-100px' });
  const { toast } = useToast();
  const [status, setStatus] = useState<SubmissionStatus>('idle');
  const [errors, setErrors] = useState<FormErrors>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileStatus, setTurnstileStatus] = useState<TurnstileStatus>(
    USE_TURNSTILE ? 'loading' : 'idle',
  );
  const [turnstileAttempt, setTurnstileAttempt] = useState(0);
  const [isInAppBrowser] = useState(detectInAppBrowser);
  const turnstileContainerRef = useRef<HTMLDivElement>(null);
  const turnstileWidgetId = useRef<string | null>(null);
  const verificationTimeoutRef = useRef<number | null>(null);
  const isSubmitting = status === 'submitting';
  const isVerified = turnstileStatus === 'verified' && turnstileToken.length > 0;
  const isTurnstileFailure = TURNSTILE_FAILURE_STATUSES.includes(turnstileStatus);

  useEffect(() => {
    if (!USE_TURNSTILE) return;

    let cancelled = false;

    const clearGuard = () => {
      if (verificationTimeoutRef.current !== null) {
        window.clearTimeout(verificationTimeoutRef.current);
        verificationTimeoutRef.current = null;
      }
    };

    const startGuard = (delay: number) => {
      clearGuard();
      verificationTimeoutRef.current = window.setTimeout(() => {
        if (cancelled) return;
        setTurnstileToken('');
        setTurnstileStatus('timeout');
      }, delay);
    };

    const handleFailure = (nextStatus: TurnstileStatus) => {
      if (cancelled) return;
      clearGuard();
      setTurnstileToken('');
      setTurnstileStatus(nextStatus);
    };

    const handleSuccess = (token: string) => {
      if (cancelled) return;
      clearGuard();
      setTurnstileToken(token);
      setTurnstileStatus('verified');
    };

    const handleInteractive = () => {
      if (cancelled) return;
      startGuard(TURNSTILE_INTERACTIVE_TIMEOUT_MS);
    };

    const initialize = async () => {
      setTurnstileStatus('loading');
      setTurnstileToken('');

      try {
        await loadTurnstileScript();
      } catch {
        handleFailure('load-error');
        return;
      }

      if (cancelled) return;

      const container = turnstileContainerRef.current;
      if (!container || !window.turnstile) {
        handleFailure('load-error');
        return;
      }

      if (turnstileWidgetId.current !== null) {
        try {
          window.turnstile.remove(turnstileWidgetId.current);
        } catch {
          // The previous widget may already be gone; a fresh render follows.
        }
        turnstileWidgetId.current = null;
      }

      container.innerHTML = '';
      setTurnstileStatus('ready');
      startGuard(TURNSTILE_RENDER_TIMEOUT_MS);

      try {
        turnstileWidgetId.current = window.turnstile.render(container, {
          sitekey: TURNSTILE_SITE_KEY as string,
          action: 'contact',
          theme: 'dark',
          appearance: 'always',
          size: 'flexible',
          retry: 'never',
          'refresh-expired': 'manual',
          callback: handleSuccess,
          'expired-callback': () => handleFailure('expired'),
          'error-callback': () => handleFailure('error'),
          'timeout-callback': () => handleFailure('timeout'),
          'unsupported-callback': () => handleFailure('unsupported'),
          'before-interactive-callback': handleInteractive,
          'after-interactive-callback': handleInteractive,
        });
      } catch {
        handleFailure('error');
      }
    };

    void initialize();

    return () => {
      cancelled = true;
      clearGuard();
      if (turnstileWidgetId.current !== null && window.turnstile) {
        try {
          window.turnstile.remove(turnstileWidgetId.current);
        } catch {
          // Ignore cleanup errors from a widget that is already gone.
        }
        turnstileWidgetId.current = null;
      }
    };
  }, [turnstileAttempt]);

  const restartVerification = () => {
    if (!USE_TURNSTILE) return;
    setTurnstileToken('');
    setTurnstileStatus('loading');
    setTurnstileAttempt((attempt) => attempt + 1);
  };

  const handleRetryVerification = () => {
    setStatus('idle');
    setErrorMessage(null);
    restartVerification();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const form = event.currentTarget;
    const formData = new FormData(form);

    // Honeypot: real visitors never see or fill this field.
    if (String(formData.get('company') ?? '').trim() !== '') {
      return;
    }

    const values: Record<FieldName, string> = {
      name: String(formData.get('name') ?? '').trim(),
      email: String(formData.get('email') ?? '').trim(),
      subject: String(formData.get('subject') ?? '').trim(),
      message: String(formData.get('message') ?? '').trim(),
    };

    setStatus('idle');
    setErrorMessage(null);

    const nextErrors = validate(values);
    setErrors(nextErrors);

    const firstInvalidField = (Object.keys(nextErrors) as FieldName[])[0];
    if (firstInvalidField) {
      document.getElementById(firstInvalidField)?.focus();
      return;
    }

    // Without a configured Worker URL, prepare the message in the visitor's
    // email app. The form must never claim the message was sent in this mode.
    if (!CONTACT_API_URL) {
      const body = `Name: ${values.name}\nEmail: ${values.email}\n\n${values.message}`;
      const mailtoUrl = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(values.subject)}&body=${encodeURIComponent(body)}`;

      window.location.href = mailtoUrl;
      setStatus('mailto');
      return;
    }

    if (!TURNSTILE_SITE_KEY) {
      setStatus('error');
      setErrorMessage('The contact form is not fully configured yet.');
      toast({
        title: 'Message could not be sent',
        description: `Please email me directly at ${CONTACT_EMAIL}.`,
        variant: 'destructive',
      });
      return;
    }

    // The button is disabled until this passes, but keep a hard guard so a
    // programmatic submit can never bypass verification.
    if (!isVerified) {
      setStatus('error');
      setErrorMessage(
        isTurnstileFailure
          ? 'Please retry the verification challenge before sending.'
          : 'Please complete the verification challenge before sending.',
      );
      return;
    }

    setStatus('submitting');

    try {
      const response = await fetch(CONTACT_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          name: values.name,
          email: values.email,
          subject: values.subject,
          message: values.message,
          company: '',
          turnstileToken,
        }),
      });

      let data: { ok?: boolean; error?: string } | null = null;
      try {
        data = (await response.json()) as { ok?: boolean; error?: string };
      } catch {
        data = null;
      }

      if (!response.ok || data?.ok !== true) {
        throw new Error(
          data?.error || `Message delivery failed with status ${response.status}.`,
        );
      }

      form.reset();
      setStatus('success');
      // Tokens are single-use, so prepare a fresh challenge for another message.
      restartVerification();
      toast({
        title: 'Message sent!',
        description: "Thank you for reaching out. I'll get back to you soon.",
      });
    } catch (error) {
      // Preserve the visitor's form data and give them a fresh token to retry.
      restartVerification();
      console.error('Contact form submission failed:', error);

      const rawMessage = error instanceof Error ? error.message : '';
      const isNetworkError =
        !rawMessage || /failed to fetch|networkerror|load failed/i.test(rawMessage);
      const message = isNetworkError
        ? 'Network error. Please check your connection and try again.'
        : rawMessage;

      setErrorMessage(message);
      setStatus('error');
      toast({
        title: 'Message could not be sent',
        description: `Please try again, or email me directly at ${CONTACT_EMAIL}.`,
        variant: 'destructive',
      });
    }
  };

  return (
    <section id="contact" className="section-padding relative" ref={ref}>
      {/* Background accent */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-primary/5 rounded-full blur-3xl" />
        <div className="absolute top-1/4 right-1/4 w-80 h-80 bg-primary/3 rounded-full blur-3xl" />
      </div>

      <div className="container-custom relative">
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.8 }}
          className="text-center mb-16"
        >
          <span className="text-primary font-display text-sm tracking-widest uppercase mb-4 block">
            Get In Touch
          </span>
          <h2 className="font-display text-3xl md:text-4xl font-bold mb-4">
            Let's Build Something <span className="text-gradient">Amazing</span>
          </h2>
          <p className="text-muted-foreground max-w-xl mx-auto">
            Have a project in mind or just want to connect? 
            I'm always open to discussing new opportunities.
          </p>
        </motion.div>

        <div className="grid lg:grid-cols-5 gap-8 max-w-5xl mx-auto">
          {/* Contact Info */}
          <motion.div
            initial={{ opacity: 0, x: -40 }}
            animate={isInView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="lg:col-span-2 space-y-6"
          >
            <div className="glass rounded-2xl p-6">
              <div className="flex items-center gap-4 mb-4">
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                  <Mail className="text-primary" size={22} aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Email</p>
                  <p className="font-medium">{CONTACT_EMAIL}</p>
                </div>
              </div>
            </div>

            <div className="glass rounded-2xl p-6">
              <div className="flex items-center gap-4 mb-4">
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                  <MapPin className="text-primary" size={22} aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Location</p>
                  <p className="font-medium">North Macedonia</p>
                </div>
              </div>
            </div>

            <div className="glass rounded-2xl p-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                  <MessageSquare className="text-primary" size={22} aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Response Time</p>
                  <p className="font-medium">Within 24 hours</p>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Contact Form */}
          <motion.div
            initial={{ opacity: 0, x: 40 }}
            animate={isInView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.8, delay: 0.3 }}
            className="lg:col-span-3"
          >
            <form
              onSubmit={handleSubmit}
              noValidate
              aria-busy={isSubmitting}
              className="glass rounded-2xl p-8 space-y-6 relative"
            >
              {/* Honeypot field for spam protection */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="company">Company</label>
                <input
                  type="text"
                  id="company"
                  name="company"
                  tabIndex={-1}
                  autoComplete="off"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-6">
                <div>
                  <label htmlFor="name" className="block text-sm font-medium mb-2">
                    Name
                  </label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    required
                    maxLength={80}
                    autoComplete="name"
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? 'name-error' : undefined}
                    className={inputClass(Boolean(errors.name))}
                    placeholder="Your name"
                  />
                  {errors.name && (
                    <p id="name-error" className="mt-2 text-sm text-destructive">
                      {errors.name}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="email" className="block text-sm font-medium mb-2">
                    Email
                  </label>
                  <input
                    type="email"
                    id="email"
                    name="email"
                    required
                    maxLength={254}
                    autoComplete="email"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'email-error' : undefined}
                    className={inputClass(Boolean(errors.email))}
                    placeholder="your@email.com"
                  />
                  {errors.email && (
                    <p id="email-error" className="mt-2 text-sm text-destructive">
                      {errors.email}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="subject" className="block text-sm font-medium mb-2">
                  Subject
                </label>
                <input
                  type="text"
                  id="subject"
                  name="subject"
                  required
                  maxLength={150}
                  aria-invalid={Boolean(errors.subject)}
                  aria-describedby={errors.subject ? 'subject-error' : undefined}
                  className={inputClass(Boolean(errors.subject))}
                  placeholder="What's this about?"
                />
                {errors.subject && (
                  <p id="subject-error" className="mt-2 text-sm text-destructive">
                    {errors.subject}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="message" className="block text-sm font-medium mb-2">
                  Message
                </label>
                <textarea
                  id="message"
                  name="message"
                  required
                  rows={5}
                  maxLength={3500}
                  aria-invalid={Boolean(errors.message)}
                  aria-describedby={errors.message ? 'message-error' : undefined}
                  className={`${inputClass(Boolean(errors.message))} resize-none`}
                  placeholder="Tell me about your project..."
                />
                {errors.message && (
                  <p id="message-error" className="mt-2 text-sm text-destructive">
                    {errors.message}
                  </p>
                )}
              </div>

              {USE_TURNSTILE && (
                <div className="space-y-3">
                  <div
                    ref={turnstileContainerRef}
                    className="flex min-h-[65px] w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-secondary/40 p-3"
                  />

                  <div id="turnstile-status" aria-live="polite" className="space-y-3">
                    <p
                      className={`text-xs ${
                        isVerified
                          ? 'text-primary'
                          : isTurnstileFailure
                            ? 'text-destructive'
                            : 'text-muted-foreground'
                      }`}
                    >
                      {getTurnstileStatusMessage(turnstileStatus)}
                    </p>

                    {isTurnstileFailure && (
                      <button
                        type="button"
                        onClick={handleRetryVerification}
                        className="inline-flex items-center gap-2 rounded-lg border border-border bg-secondary px-3 py-2 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                      >
                        <RefreshCw size={14} aria-hidden="true" />
                        Retry Verification
                      </button>
                    )}

                    {isInAppBrowser && isTurnstileFailure && (
                      <div className="space-y-2 rounded-xl border border-primary/30 bg-primary/10 p-4 text-sm">
                        <p className="font-medium text-foreground">
                          Open this page in your browser to verify
                        </p>
                        <p className="text-muted-foreground">
                          In-app browsers such as Instagram's can block Cloudflare's verification
                          step. Tap the <span className="font-semibold">⋯</span> menu in the
                          top-right corner, then choose{' '}
                          <span className="font-semibold">Open in browser</span>.
                        </p>
                        <p className="text-muted-foreground">
                          On iPhone, you can also tap the Safari icon. On Android, choose Chrome.
                          If the option is missing, copy the link below and paste it into Chrome or
                          Safari.
                        </p>
                        <a
                          href={PORTFOLIO_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Open the portfolio in your browser"
                          className="inline-flex items-center gap-2 break-all text-primary underline underline-offset-2"
                        >
                          {PORTFOLIO_URL}
                          <ExternalLink
                            size={14}
                            className="flex-shrink-0"
                            aria-hidden="true"
                          />
                        </a>
                      </div>
                    )}

                    {isInAppBrowser && !isTurnstileFailure && !isVerified && (
                      <p className="text-xs text-muted-foreground">
                        Using an in-app browser? If the challenge does not appear, open this page
                        in Chrome or Safari.
                      </p>
                    )}

                    {!isInAppBrowser &&
                      (turnstileStatus === 'unsupported' ||
                        turnstileStatus === 'load-error') && (
                        <p className="text-xs text-muted-foreground">
                          Try updating your browser or opening this page in Chrome, Safari,
                          Firefox, or Edge.
                        </p>
                      )}
                  </div>
                </div>
              )}

              <div aria-live="polite">
                {status === 'success' && (
                  <div className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/10 p-4 text-sm">
                    <CheckCircle2 className="mt-0.5 flex-shrink-0 text-primary" size={18} aria-hidden="true" />
                    <p>Your message was sent successfully. I'll get back to you soon.</p>
                  </div>
                )}
                {status === 'error' && (
                  <div role="alert" className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
                    <AlertCircle className="mt-0.5 flex-shrink-0 text-destructive" size={18} aria-hidden="true" />
                    <p>
                      {errorMessage ?? 'Your message could not be sent.'} You can also email me directly at{' '}
                      <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-2">
                        {CONTACT_EMAIL}
                      </a>
                      .
                    </p>
                  </div>
                )}
                {status === 'mailto' && (
                  <div className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/10 p-4 text-sm">
                    <Mail className="mt-0.5 flex-shrink-0 text-primary" size={18} aria-hidden="true" />
                    <p>
                      Your email app should open with the message prepared. The message is not sent until you send it
                      from your email app.
                    </p>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting || (USE_TURNSTILE && !isVerified)}
                aria-busy={isSubmitting}
                aria-describedby={USE_TURNSTILE && !isVerified ? 'turnstile-status' : undefined}
                className="w-full bg-gradient-primary text-primary-foreground py-4 rounded-xl font-medium flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-70 disabled:cursor-not-allowed glow-primary"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    Send Message
                    <Send size={18} aria-hidden="true" />
                  </>
                )}
              </button>

              <p className="text-xs text-muted-foreground text-center">
                {USE_TURNSTILE && !isVerified
                  ? 'Complete the verification challenge above to enable sending.'
                  : USE_CONTACT_API
                    ? 'Submitting sends your message securely through Cloudflare and Discord.'
                    : 'Submitting opens your email app with the message prepared. It is not sent until you send it there.'}
              </p>
            </form>
          </motion.div>
        </div>
      </div>
    </section>
  );
};
