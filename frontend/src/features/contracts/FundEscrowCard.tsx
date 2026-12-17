/**
 * Fund escrow: the employer pays the contract price into escrow (D-016). All of the browser's
 * Stripe code lives in this file (D-017).
 *
 * Who calls whom (3 files):
 * 1. ContractDetailPage.tsx: NextStep shows <FundEscrowCard> (employer, AWAITING_FUNDING).
 * 2. "Fund escrow" → openPaymentForm → startCheckout (contractsApi.ts)
 *    → POST /api/contracts/:id/checkout (backend: startContractCheckout) → { clientSecret }.
 * 3. A clientSecret in state → <CheckoutElementsProvider> loads that Checkout Session from
 *    Stripe → <PaymentForm> shows Stripe's form (an iframe: our code never sees the card).
 * 4. "Pay" → pay → checkout.confirm(): only the browser and Stripe talk here.
 * 5. Paid → refreshPayment (contractsApi.ts) → POST /api/contracts/:id/refresh-payment
 *    (backend: refreshContractPayment) → the contract, ACTIVE if Stripe says it's paid.
 * 6. refreshPayment invalidates the 'Contract' tag → getContract on ContractDetailPage fetches
 *    again → status ACTIVE → NextStep shows "Escrow funded" instead of this card.
 *
 * Stripe's webhook funds the contract too (backend only): whichever comes second changes
 * nothing. Payment methods that leave our site (a bank) come back to ContractDetailPage with
 * ?payment=return, and the page calls refreshPayment itself.
 */
import {
  CheckoutElementsProvider,
  PaymentElement,
  useCheckoutElements,
} from '@stripe/react-stripe-js/checkout';
import { loadStripe, type Appearance } from '@stripe/stripe-js';
import { Loader2Icon, LockIcon, ShieldCheckIcon } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatCents } from '@/features/jobs/jobsApi';
import type { ApiError } from '@/lib/axios';
import { isStripeTestMode, stripePublishableKey } from '@/lib/utils';
import { useRefreshPaymentMutation, useStartCheckoutMutation, type Contract } from './contractsApi';

/**
 * Stripe.js, loaded once, and only with a test key until live payments are switched on (D-004). Importing
 * @stripe/stripe-js also loads Stripe's script on every page: Stripe uses it to spot fraud.
 * It's made here, outside any component, because <CheckoutElementsProvider>'s `stripe` prop
 * can't change once it's set (a component would make a new one on every render).
 */
const stripePromise = isStripeTestMode ? loadStripe(stripePublishableKey) : null;
if (!stripePromise) {
  // For developers only: users just see "Payments are unavailable right now".
  console.warn(
    'Stripe is not configured: set VITE_STRIPE_PUBLISHABLE_KEY=pk_test_… in frontend/.env.local',
  );
}

/** Stripe's payment form in our colours: light or dark like the app, emerald accents. */
function getStripeAppearance(theme: string | undefined): Appearance {
  const isDark = theme === 'dark';
  return {
    theme: isDark ? 'night' : 'stripe',
    variables: { colorPrimary: isDark ? '#10b981' : '#059669', borderRadius: '8px' },
  };
}

/**
 * Steps 3-5: Stripe's payment form (Payment Element) and the Pay button. Card details go from
 * Stripe's form straight to Stripe: our app and our backend never see them.
 * In: contractId, onProcessing (FundEscrowCard's "close the form"), and `checkout`, which comes
 * from <CheckoutElementsProvider> through React context (useCheckoutElements), not as a prop.
 * Out: checkout.confirm() to Stripe, then refreshPayment to our backend.
 */
function PaymentForm({
  contractId,
  onProcessing,
}: {
  contractId: string;
  onProcessing: () => void;
}) {
  // Step 3: what the provider loaded: 'loading', 'error', or 'success' with `checkout`.
  const checkoutState = useCheckoutElements();
  const [refreshPayment] = useRefreshPaymentMutation();
  const [isPaying, setIsPaying] = useState(false);

  if (checkoutState.type === 'loading') {
    return (
      <div className="flex h-32 items-center justify-center">
        <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (checkoutState.type === 'error') {
    return <p className="text-sm text-destructive">{checkoutState.error.message}</p>;
  }
  const { checkout } = checkoutState;

  const pay = async () => {
    setIsPaying(true);
    // Step 4: Stripe.js sends the card to Stripe and confirms the payment. Only payment
    // methods that need another page (e.g. a bank) leave our site.
    const result = await checkout.confirm({ redirect: 'if_required' });
    if (result.type === 'error') {
      toast.error(result.error.message); // e.g. a declined card: the form stays, try another
      setIsPaying(false);
      // The contract may have been cancelled meanwhile (its session expired, D-021): refetching
      // it shows that, and this form goes away.
      void refreshPayment(contractId);
      return;
    }
    try {
      // Step 5: our backend asks Stripe and answers with the contract. Step 6 then happens by
      // itself: the 'Contract' tag makes ContractDetailPage fetch the contract again.
      const contract = await refreshPayment(contractId).unwrap();
      if (contract.status === 'AWAITING_FUNDING') {
        toast.info('Your payment is processing. The contract starts when Stripe confirms it.');
        onProcessing(); // FundEscrowCard closes the form
      } else {
        toast.success('Escrow funded. The work can start.');
      }
    } catch (error) {
      // The webhook still funds the contract: reloading the page shows it.
      toast.error((error as ApiError).message);
    }
    setIsPaying(false);
  };

  return (
    <div className="space-y-4">
      <PaymentElement />
      <Button className="w-full" onClick={pay} disabled={!checkout.canConfirm || isPaying}>
        <LockIcon /> {isPaying ? 'Paying…' : `Pay ${checkout.total.total.amount}`}
      </Button>
    </div>
  );
}

/**
 * Steps 1-3: the employer's card before funding: the price, then "Fund escrow" opens Stripe's
 * payment form. NextStep on ContractDetailPage shows it.
 * In: the contract. Out: startCheckout to our backend. State: the client secret (null → the
 * "Fund escrow" button, a secret → Stripe's form).
 */
export default function FundEscrowCard({ contract }: { contract: Contract }) {
  const [startCheckout, { isLoading }] = useStartCheckoutMutation();
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const { resolvedTheme } = useTheme();
  // New options only when the secret or the theme changes (a theme change restyles the form).
  const checkoutOptions = useMemo(
    () => ({
      clientSecret: clientSecret ?? '',
      elementsOptions: { appearance: getStripeAppearance(resolvedTheme) },
    }),
    [clientSecret, resolvedTheme],
  );

  // Step 2: our backend creates (or reuses) the Checkout Session and returns its client secret.
  const openPaymentForm = async () => {
    try {
      setClientSecret(await startCheckout(contract.id).unwrap());
    } catch (error) {
      toast.error((error as ApiError).message); // 409 "already paid" also refetches the page
    }
  };

  return (
    <Card className="border-primary/40">
      <CardContent className="space-y-4 pt-6">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <ShieldCheckIcon className="size-5" />
          </div>
          <div className="space-y-1">
            <p className="font-medium">Fund escrow to start the work</p>
            <p className="text-sm text-muted-foreground">
              You pay {formatCents(contract.priceCents)} now. We hold it until you approve the work,
              then the freelancer gets paid.
            </p>
          </div>
        </div>

        {!stripePromise ? (
          <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">
            Payments are unavailable right now. Please try again later.
          </p>
        ) : clientSecret ? (
          // Step 3: the provider loads the session from Stripe and shares it with PaymentForm.
          <CheckoutElementsProvider stripe={stripePromise} options={checkoutOptions}>
            <PaymentForm contractId={contract.id} onProcessing={() => setClientSecret(null)} />
          </CheckoutElementsProvider>
        ) : (
          <Button className="w-full" onClick={openPaymentForm} disabled={isLoading}>
            <LockIcon /> {isLoading ? 'Opening payment…' : 'Fund escrow'}
          </Button>
        )}

        {isStripeTestMode && (
          <p className="text-xs text-muted-foreground">
            Test environment: pay with card 4242 4242 4242 4242, any future date and any CVC.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
