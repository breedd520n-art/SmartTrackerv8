import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

export type Profile = {
  id: string;
  email: string;
  paypal_email: string | null;
  crypto_wallet_address: string | null;
  preferred_payout_method: 'paypal' | 'crypto';
  referral_code: string | null;
  referred_by_code: string | null;
  is_admin?: boolean;
};

export type Subscription = {
  id: string;
  user_id: string;
  status: 'trial' | 'active' | 'canceled' | 'paused';
  start_date: string;
  trial_end_date: string | null;
  current_streak_months: number;
  tier: 'basic' | 'pro';
  billing_cycle: 'monthly' | 'annual';
  renews_at: string | null;
};

export type Invoice = {
  id: string;
  user_id: string;
  amount_paid: number;
  payment_currency: 'USD' | 'USDC' | 'USDT';
  payment_date: string;
  cashback_processed: boolean;
};

export type PartnerIntegration = {
  partner_id: string;
  partner_name: string;
  integration_type: 'broker' | 'app';
  referral_link_template: string;
  bonus_payout_rate: number;
  bonus_display_text: string;
  is_active: boolean;
};

export type UserPartnerLink = {
  link_id: string;
  user_id: string;
  partner_id: string;
  external_account_number: string;
  verification_status: 'pending' | 'approved' | 'disconnected';
  total_bonus_paid_out: number;
};

export type PortfolioHolding = {
  id: string;
  user_id: string;
  asset_id: string;
  asset_symbol: string;
  asset_category: string;
  quantity: number;
  avg_buy_price: number;
  notes: string | null;
  created_at: string;
};

export type PriceAlert = {
  id: string;
  user_id: string;
  asset_id: string;
  asset_symbol: string;
  target_price: number;
  direction: 'above' | 'below';
  triggered: boolean;
  created_at: string;
};

export type ReferralRecord = {
  id: string;
  referrer_user_id: string;
  referral_code: string;
  referred_email: string | null;
  status: 'pending' | 'converted';
  reward_applied: boolean;
  created_at: string;
};

export type TradeRecord = {
  id: string;
  user_id: string;
  asset_id: string;
  asset_symbol: string;
  side: 'buy' | 'sell';
  order_type: 'market' | 'limit';
  quantity: number;
  price: number;
  total_value: number;
  status: 'filled' | 'pending' | 'canceled';
  created_at: string;
};

export type AdRevenuePool = {
  id: string;
  user_id: string;
  total_impressions: number;
  total_earnings: number;
  available_balance: number;
  withdrawn_amount: number;
  last_impression_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AdImpression = {
  id: string;
  user_id: string;
  ad_unit: string;
  revenue_cents: number;
  user_share_cents: number;
  app_share_cents: number;
  created_at: string;
};

export type AdRevenueWithdrawal = {
  id: string;
  user_id: string;
  amount: number;
  payout_method: 'paypal' | 'crypto';
  status: 'pending' | 'completed' | 'rejected';
  created_at: string;
  processed_at: string | null;
};

export type AffiliateCommission = {
  id: string;
  referrer_user_id: string;
  referred_user_id: string;
  commission_type: 'subscription' | 'broker_link' | 'trade_activity';
  commission_amount: number;
  status: 'pending' | 'paid';
  created_at: string;
  paid_at: string | null;
};

export type SubscriptionPayment = {
  id: string;
  user_id: string;
  reference_code: string;
  payment_method: 'usdt_bep20' | 'usdc' | 'paypal';
  amount_usd: number;
  status: 'pending' | 'submitted' | 'confirmed' | 'canceled';
  tx_hash: string | null;
  paypal_transaction_id: string | null;
  billing_period_months: number;
  created_at: string;
  submitted_at: string | null;
  confirmed_at: string | null;
};

export type MerchantPaymentConfig = {
  usdt_bep20_address: string;
  usdc_address: string;
  paypal_email: string;
  subscription_price_usd: number;
  pro_monthly_price_usd: number;
  annual_basic_price_usd: number;
  annual_pro_price_usd: number;
  affiliate_commission_pct: number;
};

export type CreatorWithdrawal = {
  id: string;
  amount: number;
  payout_method: 'paypal' | 'crypto' | 'usdt_bep20';
  status: 'pending' | 'completed' | 'rejected';
  reference_note: string | null;
  created_at: string;
  processed_at: string | null;
};
