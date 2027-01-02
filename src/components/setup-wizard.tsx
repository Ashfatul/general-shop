"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { useLocale } from "@/components/locale-provider";
import { Button, InlineNotice, PasswordInput, SearchableSelect } from "@/components/ui";

const timezones = [
  "Asia/Dhaka",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "UTC",
];

const currencies = ["BDT", "USD", "INR", "EUR", "GBP", "SGD", "AED"];

export function SetupWizard() {
  const router = useRouter();
  const { locale, setLocale } = useLocale();
  const isBn = locale === "bn";
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [systemName, setSystemName] = useState("General Shop");
  const [description, setDescription] = useState(
    "A modern retail operations platform for independent shops in Bangladesh.",
  );
  const [currency, setCurrency] = useState("BDT");
  const [defaultTaxRateBps, setDefaultTaxRateBps] = useState("0");
  const [timezone, setTimezone] = useState("Asia/Dhaka");
  const [defaultLocale, setDefaultLocale] = useState<"en" | "bn">("en");
  const [supportEmail, setSupportEmail] = useState("");
  const [supportPhone, setSupportPhone] = useState("");
  const [storeName, setStoreName] = useState("");
  const [storeSlug, setStoreSlug] = useState("");
  const [storeBusinessType, setStoreBusinessType] = useState("General retail");
  const [storeAddress, setStoreAddress] = useState("");

  function validateStep(current: number) {
    if (current === 1) {
      if (name.trim().length < 2) {
        return isBn ? "সুপার অ্যাডমিনের নাম লিখুন।" : "Enter the super admin name.";
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return isBn
          ? "সঠিক সুপার অ্যাডমিন ইমেইল লিখুন।"
          : "Enter a valid super admin email.";
      }
      if (password.length < 12) {
        return isBn
          ? "পাসওয়ার্ড কমপক্ষে ১২ অক্ষরের হতে হবে।"
          : "Password must be at least 12 characters.";
      }
      if (password !== confirmPassword) {
        return isBn ? "পাসওয়ার্ড মিলছে না।" : "Passwords do not match.";
      }
    }
    if (current === 2) {
      if (systemName.trim().length < 2) {
        return isBn ? "সিস্টেমের নাম লিখুন।" : "Enter the system name.";
      }
      const tax = Number(defaultTaxRateBps);
      if (!Number.isFinite(tax) || tax < 0 || tax > 100) {
        return isBn
          ? "কর হার ০ থেকে ১০০% এর মধ্যে লিখুন।"
          : "Enter a tax rate between 0 and 100%.";
      }
    }
    if (current === 3) {
      if (storeName.trim().length < 2) {
        return isBn ? "প্রথম স্টোরের নাম লিখুন।" : "Enter the first store name.";
      }
      if (!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(storeSlug)) {
        return isBn
          ? "৩–৪০ অক্ষরের ছোট হাতের সাবডোমেইন বেছে নিন।"
          : "Choose a 3–40 character lowercase subdomain.";
      }
      if (storeAddress.trim().length < 5) {
        return isBn ? "স্টোরের ঠিকানা লিখুন।" : "Enter the store address.";
      }
    }
    return "";
  }

  function next() {
    const message = validateStep(step);
    if (message) {
      setError(message);
      return;
    }
    setError("");
    setStep((current) => Math.min(3, current + 1));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = validateStep(3);
    if (message) {
      setError(message);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/system/setup", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          systemName: systemName.trim(),
          description: description.trim(),
          currency,
          defaultTaxRateBps: Math.round(Number(defaultTaxRateBps) * 100),
          timezone,
          defaultLocale,
          supportEmail: supportEmail.trim(),
          supportPhone: supportPhone.trim(),
          storeName: storeName.trim(),
          storeSlug: storeSlug.trim().toLowerCase(),
          storeBusinessType: storeBusinessType.trim(),
          storeAddress: storeAddress.trim(),
        }),
      });
      const result = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        setError(
          result.error?.message ??
            (isBn ? "সেটআপ সম্পন্ন করা যায়নি।" : "Setup could not be completed."),
        );
        return;
      }
      const loginResponse = await fetch("/api/v1/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (loginResponse.ok) {
        router.push("/dashboard");
        router.refresh();
      } else {
        router.push("/login");
      }
    } catch {
      setError(
        isBn
          ? "নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।"
          : "Network error. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const stepLabels = isBn
    ? ["সুপার অ্যাডমিন", "সিস্টেম বেসিক", "প্রথম স্টোর"]
    : ["Super admin", "System basics", "First store"];

  return (
    <main className="auth-page">
      <section className="auth-card setup-wizard-card" style={{ maxWidth: 760 }}>
        <div className="settings-panel-head">
          <div className="auth-brand">
            <span aria-hidden="true" className="brand-mark">
              <Icon name="store" />
            </span>
            <span>{isBn ? "জেনারেল শপ সেটআপ" : "General Shop Setup"}</span>
          </div>
          <button
            className="secondary-button"
            onClick={() => setLocale(isBn ? "en" : "bn")}
            type="button"
          >
            <Icon className="button-icon" name="language" />
            <span>{isBn ? "English" : "বাংলা"}</span>
          </button>
        </div>
        <p className="eyebrow">{isBn ? "প্রথমবারের সেটআপ" : "First-time setup"}</p>
        <h1>
          {isBn
            ? "স্বাগতম — সিস্টেম কনফিগার করুন"
            : "Welcome — let's configure your system"}
        </h1>
        <p className="auth-intro">
          {isBn
            ? "সুপার অ্যাডমিন অ্যাকাউন্ট তৈরি করুন, সিস্টেম ডিফল্ট ঠিক করুন এবং প্রথম স্টোর কনফিগার করুন।"
            : "Create the super admin account, set the system defaults, and configure the first store."}
        </p>

        <ol className="setup-steps">
          {stepLabels.map((label, index) => (
            <li
              className={`setup-step${step === index + 1 ? " is-active" : ""}${step > index + 1 ? " is-done" : ""}`}
              key={label}
            >
              <span>{step > index + 1 ? <Icon name="check" /> : index + 1}</span>
              {label}
            </li>
          ))}
        </ol>

        <form className="auth-form" onSubmit={submit}>
          {step === 1 ? (
            <div className="field-grid">
              <div className="field" style={{ gridColumn: "1 / -1" }}>
                <label htmlFor="setup-name">
                  {isBn ? "সুপার অ্যাডমিনের নাম" : "Super admin name"}
                </label>
                <input
                  id="setup-name"
                  onChange={(event) => setName(event.target.value)}
                  placeholder={isBn ? "আপনার পূর্ণ নাম" : "Your full name"}
                  required
                  value={name}
                />
              </div>
              <div className="field" style={{ gridColumn: "1 / -1" }}>
                <label htmlFor="setup-email">
                  {isBn ? "সুপার অ্যাডমিন ইমেইল" : "Super admin email"}
                </label>
                <input
                  autoComplete="email"
                  id="setup-email"
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="admin@example.com"
                  required
                  type="email"
                  value={email}
                />
              </div>
              <PasswordInput
                autoComplete="new-password"
                label={isBn ? "পাসওয়ার্ড" : "Password"}
                minLength={12}
                onChange={(event) => setPassword(event.target.value)}
                required
                toggleLabels={{
                  show: isBn ? "দেখান" : "Show password",
                  hide: isBn ? "লুকান" : "Hide password",
                }}
                value={password}
              />
              <PasswordInput
                autoComplete="new-password"
                label={isBn ? "পাসওয়ার্ড নিশ্চিত করুন" : "Confirm password"}
                minLength={12}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
                toggleLabels={{
                  show: isBn ? "দেখান" : "Show password",
                  hide: isBn ? "লুকান" : "Hide password",
                }}
                value={confirmPassword}
              />
            </div>
          ) : null}

          {step === 2 ? (
            <div className="field-grid">
              <div className="field">
                <label htmlFor="setup-system-name">
                  {isBn ? "সিস্টেমের নাম" : "System name"}
                </label>
                <input
                  id="setup-system-name"
                  onChange={(event) => setSystemName(event.target.value)}
                  required
                  value={systemName}
                />
              </div>
              <SearchableSelect
                label={isBn ? "ডিফল্ট মুদ্রা" : "Default currency"}
                onChange={setCurrency}
                options={currencies.map((code) => ({ value: code, label: code }))}
                value={currency}
              />
              <div className="field" style={{ gridColumn: "1 / -1" }}>
                <label htmlFor="setup-description">
                  {isBn ? "সিস্টেমের বিবরণ" : "System description"}
                </label>
                <textarea
                  id="setup-description"
                  onChange={(event) => setDescription(event.target.value)}
                  rows={3}
                  value={description}
                />
              </div>
              <div className="field">
                <label htmlFor="setup-tax">
                  {isBn ? "ডিফল্ট কর হার (%)" : "Default tax rate (%)"}
                </label>
                <input
                  id="setup-tax"
                  min={0}
                  max={100}
                  onChange={(event) => setDefaultTaxRateBps(event.target.value)}
                  step="0.01"
                  type="number"
                  value={defaultTaxRateBps}
                />
                <span className="field-help">
                  {isBn
                    ? "স্টোর ওভাররাইড না করলে এই হার ব্যবহার করবে।"
                    : "Stores inherit this rate unless they override it."}
                </span>
              </div>
              <SearchableSelect
                label={isBn ? "সিস্টেম টাইমজোন" : "System timezone"}
                onChange={setTimezone}
                options={timezones.map((zone) => ({ value: zone, label: zone }))}
                value={timezone}
              />
              <div className="field">
                <label htmlFor="setup-locale">
                  {isBn ? "ডিফল্ট ভাষা" : "Default language"}
                </label>
                <select
                  id="setup-locale"
                  onChange={(event) =>
                    setDefaultLocale(event.target.value as "en" | "bn")
                  }
                  value={defaultLocale}
                >
                  <option value="en">English</option>
                  <option value="bn">বাংলা</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="setup-support-email">
                  {isBn ? "সাপোর্ট ایمেইল" : "Support email"}
                </label>
                <input
                  id="setup-support-email"
                  onChange={(event) => setSupportEmail(event.target.value)}
                  placeholder="support@example.com"
                  type="email"
                  value={supportEmail}
                />
              </div>
              <div className="field">
                <label htmlFor="setup-support-phone">
                  {isBn ? "সাপোর্ট ফোন" : "Support phone"}
                </label>
                <input
                  id="setup-support-phone"
                  onChange={(event) => setSupportPhone(event.target.value)}
                  placeholder="+8801XXXXXXXXX"
                  value={supportPhone}
                />
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="field-grid">
              <div className="field">
                <label htmlFor="setup-store-name">
                  {isBn ? "প্রথম স্টোরের নাম" : "First store name"}
                </label>
                <input
                  id="setup-store-name"
                  onChange={(event) => setStoreName(event.target.value)}
                  placeholder={isBn ? "আমার স্টোর" : "My Store"}
                  required
                  value={storeName}
                />
              </div>
              <div className="field">
                <label htmlFor="setup-store-slug">
                  {isBn ? "স্টোর সাবডোমেইন" : "Store subdomain"}
                </label>
                <input
                  id="setup-store-slug"
                  onChange={(event) => setStoreSlug(event.target.value.toLowerCase())}
                  placeholder="my-store"
                  required
                  value={storeSlug}
                />
                <span className="field-help">
                  {isBn
                    ? "শুধু ছোট হাতের অক্ষর, সংখ্যা ও হাইফেন।"
                    : "Letters, numbers, and hyphens only."}
                </span>
              </div>
              <div className="field">
                <label htmlFor="setup-store-type">
                  {isBn ? "ব্যবসার ধরন" : "Business type"}
                </label>
                <input
                  id="setup-store-type"
                  onChange={(event) => setStoreBusinessType(event.target.value)}
                  value={storeBusinessType}
                />
              </div>
              <div className="field">
                <label htmlFor="setup-store-address">
                  {isBn ? "স্টোরের ঠিকানা" : "Store address"}
                </label>
                <input
                  id="setup-store-address"
                  onChange={(event) => setStoreAddress(event.target.value)}
                  placeholder={isBn ? "রাস্তা, শহর" : "Street, city"}
                  required
                  value={storeAddress}
                />
              </div>
            </div>
          ) : null}

          {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}

          <div className="setup-actions">
            {step > 1 ? (
              <Button
                icon="arrowLeft"
                onClick={() => {
                  setError("");
                  setStep((current) => Math.max(1, current - 1));
                }}
                type="button"
                variant="secondary"
              >
                {isBn ? "পেছনে" : "Back"}
              </Button>
            ) : null}
            {step < 3 ? (
              <Button icon="arrow" onClick={next} type="button">
                {isBn ? "চালিয়ে যান" : "Continue"}
              </Button>
            ) : (
              <Button busy={busy} icon="check" type="submit">
                {busy
                  ? isBn
                    ? "সেটআপ চলছে..."
                    : "Setting up..."
                  : isBn
                    ? "সেটআপ সম্পন্ন করুন"
                    : "Complete setup"}
              </Button>
            )}
          </div>
        </form>
      </section>
    </main>
  );
}
