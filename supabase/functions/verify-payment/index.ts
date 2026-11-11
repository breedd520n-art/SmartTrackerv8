import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

if (req.method === "OPTIONS") {
  return new Response(null, { status: 200, headers: corsHeaders });
}

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

try {
  const body = await req.json();
  const { action } = body;

  // GET_MERCHANT_CONFIG — returns receiving addresses + all pricing tiers
  if (action === "get_config") {
    const { data, error } = await supabase
      .from("merchant_payment_config")
      .select("*")
      .limit(1)
      .single();

    if (error) {
      return new Response(JSON.stringify({ error: "Failed to load payment config" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({
      usdt_bep20_address: data.usdt_bep20_address,
      usdc_address: data.usdc_address,
      paypal_email: data.paypal_email,
      subscription_price_usd: Number(data.subscription_price_usd),
      pro_monthly_price_usd: Number(data.pro_monthly_price_usd ?? 19.99),
      annual_basic_price_usd: Number(data.annual_basic_price_usd ?? 99.00),
      annual_pro_price_usd: Number(data.annual_pro_price_usd ?? 199.00),
      affiliate_commission_pct: Number(data.affiliate_commission_pct),
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // CREATE_PAYMENT — creates a pending payment record with a unique reference code
  // Supports tier ('basic' | 'pro') and billing_cycle ('monthly' | 'annual')
  if (action === "create_payment") {
    const { user_id, payment_method, tier, billing_cycle } = body;

    if (!user_id || !payment_method) {
      return new Response(JSON.stringify({ error: "Missing user_id or payment_method" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const selectedTier = tier === "pro" ? "pro" : "basic";
    const selectedCycle = billing_cycle === "annual" ? "annual" : "monthly";

    // Get all pricing from config
    const { data: config } = await supabase
      .from("merchant_payment_config")
      .select("subscription_price_usd, pro_monthly_price_usd, annual_basic_price_usd, annual_pro_price_usd")
      .limit(1)
      .single();

    // Determine amount based on tier + cycle
    let amount: number;
    let billingMonths: number;

    if (selectedTier === "pro" && selectedCycle === "annual") {
      amount = Number(config?.annual_pro_price_usd ?? 199.00);
      billingMonths = 12;
    } else if (selectedTier === "pro" && selectedCycle === "monthly") {
      amount = Number(config?.pro_monthly_price_usd ?? 19.99);
      billingMonths = 1;
    } else if (selectedTier === "basic" && selectedCycle === "annual") {
      amount = Number(config?.annual_basic_price_usd ?? 99.00);
      billingMonths = 12;
    } else {
      amount = Number(config?.subscription_price_usd ?? 9.99);
      billingMonths = 1;
    }

    // Generate unique reference code
    const refCode = `ST-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const { data, error } = await supabase
      .from("subscription_payments")
      .insert({
        user_id,
        reference_code: refCode,
        payment_method,
        amount_usd: amount,
        status: "pending",
        billing_period_months: billingMonths,
      })
      .select("*")
      .single();

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({
      payment: data,
      tier: selectedTier,
      billing_cycle: selectedCycle,
      amount,
      billing_months: billingMonths,
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // SUBMIT_PAYMENT — user marks payment as submitted with tx hash / paypal txn id
  if (action === "submit_payment") {
    const { payment_id, user_id, tx_hash, paypal_transaction_id } = body;

    if (!payment_id || !user_id) {
      return new Response(JSON.stringify({ error: "Missing payment_id or user_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const updateData: Record<string, unknown> = {
      status: "submitted",
      submitted_at: new Date().toISOString(),
    };
    if (tx_hash) updateData.tx_hash = tx_hash;
    if (paypal_transaction_id) updateData.paypal_transaction_id = paypal_transaction_id;

    const { data, error } = await supabase
      .from("subscription_payments")
      .update(updateData)
      .eq("id", payment_id)
      .eq("user_id", user_id)
      .eq("status", "pending")
      .select("*")
      .single();

    if (error || !data) {
      return new Response(JSON.stringify({ error: "Payment not found or already submitted" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ payment: data }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // CONFIRM_PAYMENT — admin/service confirms payment received
  // Activates subscription, creates invoice, triggers affiliate commission + referral conversion
  // Now sets tier + billing_cycle + renews_at on the subscription
  if (action === "confirm_payment") {
    const { payment_id, tier, billing_cycle } = body;

    if (!payment_id) {
      return new Response(JSON.stringify({ error: "Missing payment_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: payment, error: payErr } = await supabase
      .from("subscription_payments")
      .select("*")
      .eq("id", payment_id)
      .single();

    if (payErr || !payment) {
      return new Response(JSON.stringify({ error: "Payment not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (payment.status === "confirmed") {
      return new Response(JSON.stringify({ error: "Payment already confirmed" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const confirmedTier = tier === "pro" ? "pro" : "basic";
    const confirmedCycle = billing_cycle === "annual" ? "annual" : "monthly";
    const billingMonths = Number(payment.billing_period_months) || 1;
    const now = new Date();
    const renewsAt = new Date(now.getTime() + billingMonths * 30 * 24 * 60 * 60 * 1000).toISOString();

    // 1. Mark payment as confirmed
    await supabase
      .from("subscription_payments")
      .update({
        status: "confirmed",
        confirmed_at: now.toISOString(),
      })
      .eq("id", payment_id);

    // 2. Activate subscription with tier + billing cycle + renewal date
    const { data: existingSub } = await supabase
      .from("subscriptions")
      .select("*")
      .eq("user_id", payment.user_id)
      .maybeSingle();

    if (existingSub) {
      await supabase
        .from("subscriptions")
        .update({
          status: "active",
          tier: confirmedTier,
          billing_cycle: confirmedCycle,
          renews_at: renewsAt,
          current_streak_months: Math.max(1, existingSub.current_streak_months + 1),
        })
        .eq("user_id", payment.user_id);
    } else {
      await supabase.from("subscriptions").insert({
        user_id: payment.user_id,
        status: "active",
        tier: confirmedTier,
        billing_cycle: confirmedCycle,
        renews_at: renewsAt,
        current_streak_months: 1,
      });
    }

    // 3. Create invoice
    const currencyMap: Record<string, string> = {
      usdt_bep20: "USDT",
      usdc: "USDC",
      paypal: "USD",
    };
    await supabase.from("invoices").insert({
      user_id: payment.user_id,
      amount_paid: Number(payment.amount_usd),
      payment_currency: currencyMap[payment.payment_method] ?? "USD",
      payment_date: now.toISOString(),
      cashback_processed: false,
    });

    // 4. Trigger affiliate commission + referral conversion
    const { data: profile } = await supabase
      .from("profiles")
      .select("referred_by_code")
      .eq("id", payment.user_id)
      .maybeSingle();

    if (profile?.referred_by_code) {
      const { data: referrer } = await supabase
        .from("profiles")
        .select("id")
        .eq("referral_code", profile.referred_by_code)
        .maybeSingle();

      if (referrer) {
        const { data: config } = await supabase
          .from("merchant_payment_config")
          .select("affiliate_commission_pct")
          .limit(1)
          .single();

        const commissionPct = Number(config?.affiliate_commission_pct ?? 20);
        const commissionAmount = (Number(payment.amount_usd) * commissionPct) / 100;

        await supabase.from("affiliate_commissions").insert({
          referrer_user_id: referrer.id,
          referred_user_id: payment.user_id,
          commission_type: "subscription",
          commission_amount: commissionAmount,
          status: "pending",
        });

        await supabase
          .from("referral_tracking")
          .update({ status: "converted" })
          .eq("referrer_user_id", referrer.id)
          .eq("referral_code", profile.referred_by_code);
      }
    }

    return new Response(JSON.stringify({
      success: true,
      message: `Payment confirmed — ${confirmedTier} ${confirmedCycle} subscription activated`,
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // GET_PAYMENTS — returns user's payment history
  if (action === "get_payments") {
    const { user_id } = body;

    if (!user_id) {
      return new Response(JSON.stringify({ error: "Missing user_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data, error } = await supabase
      .from("subscription_payments")
      .select("*")
      .eq("user_id", user_id)
      .order("created_at", { ascending: false });

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ payments: data }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ error: "Unknown action" }), {
    status: 400,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
} catch (err) {
  return new Response(JSON.stringify({ error: String(err) }), {
    status: 500,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
