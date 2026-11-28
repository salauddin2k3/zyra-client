'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { useAuth } from '../../lib/auth';
import { apiFetch } from '../../lib/api';
import PasswordInput from '../../components/PasswordInput';
import { ButtonSpinner } from '../../components/LoadingComponents';

export default function AdminSettingsPage() {
  const { user, logout, refreshSession } = useAuth();
  const router = useRouter();

  // ── Email Change State ──
  const [newEmail, setNewEmail] = useState('');
  const [confirmEmail, setConfirmEmail] = useState('');
  const [emailCurrentPassword, setEmailCurrentPassword] = useState('');
  const [emailSubmitting, setEmailSubmitting] = useState(false);
  const [emailError, setEmailError] = useState('');

  // ── Password Change State ──
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSubmitting, setPasswordSubmitting] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // ── Handle Email Change ──
  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError('');

    const targetEmail = newEmail.trim().toLowerCase();
    const targetConfirm = confirmEmail.trim().toLowerCase();

    if (!targetEmail) {
      setEmailError('নতুন ইমেইল এড্রেস লিখুন');
      return;
    }

    if (targetEmail === user?.email?.toLowerCase().trim()) {
      setEmailError('নতুন ইমেইলটি বর্তমান ইমেইলের মতোই');
      return;
    }

    if (!targetConfirm) {
      setEmailError('নতুন ইমেইল নিশ্চিতকরণ আবশ্যক');
      return;
    }

    if (targetEmail !== targetConfirm) {
      setEmailError('নতুন ইমেইল এবং নিশ্চিতকরণ ইমেইল মিলছে না');
      return;
    }

    if (!emailCurrentPassword) {
      setEmailError('ইমেইল পরিবর্তন করতে বর্তমান পাসওয়ার্ড আবশ্যক');
      return;
    }

    setEmailSubmitting(true);
    try {
      const res = await apiFetch<{ success: boolean; message: string; email: string }>(
        '/api/admin/profile/change-email',
        {
          method: 'PUT',
          body: JSON.stringify({
            newEmail: targetEmail,
            currentPassword: emailCurrentPassword,
          }),
        },
      );

      toast.success(res.message || 'ইমেইল সফলভাবে পরিবর্তন করা হয়েছে');
      setNewEmail('');
      setConfirmEmail('');
      setEmailCurrentPassword('');
      await refreshSession();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ইমেইল পরিবর্তন করা সম্ভব হয়নি';
      setEmailError(msg);
      toast.error(msg);
    } finally {
      setEmailSubmitting(false);
    }
  };

  // ── Handle Password Change ──
  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');

    if (!currentPassword) {
      setPasswordError('বর্তমান পাসওয়ার্ড আবশ্যক');
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError('নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('নতুন পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড মিলছে না');
      return;
    }

    if (newPassword === currentPassword) {
      setPasswordError('নতুন পাসওয়ার্ড বর্তমান পাসওয়ার্ডের থেকে ভিন্ন হতে হবে');
      return;
    }

    setPasswordSubmitting(true);
    try {
      const res = await apiFetch<{ success: boolean; message: string }>(
        '/api/admin/profile/change-password',
        {
          method: 'PUT',
          body: JSON.stringify({
            currentPassword,
            newPassword,
            confirmPassword,
          }),
        },
      );

      toast.success(
        res.message || 'পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে। নতুন পাসওয়ার্ড দিয়ে পুনরায় লগইন করুন...',
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setIsLoggingOut(true);

      // Auto logout and redirect after 2 seconds
      setTimeout(async () => {
        try {
          await logout();
        } catch {
          // ignore
        } finally {
          router.push('/admin/login');
        }
      }, 2000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'পাসওয়ার্ড পরিবর্তন করা সম্ভব হয়নি';
      setPasswordError(msg);
      toast.error(msg);
      setPasswordSubmitting(false);
    }
  };

  const cardStyle: React.CSSProperties = {
    background: '#ffffff',
    borderRadius: 'var(--radius-lg, 12px)',
    border: '1px solid var(--color-border)',
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
    padding: 'var(--space-xl, 24px)',
    display: 'flex',
    flexDirection: 'column',
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: '0.875rem',
    fontWeight: 600,
    color: 'var(--color-text)',
    marginBottom: 6,
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '10px 14px',
    border: '1px solid var(--color-border)',
    borderRadius: 'var(--radius-sm, 6px)',
    fontSize: '0.925rem',
    background: '#ffffff',
    outline: 'none',
  };

  const btnPrimary: React.CSSProperties = {
    padding: '11px 20px',
    background: 'var(--color-accent)',
    color: '#ffffff',
    border: 'none',
    borderRadius: 'var(--radius-sm, 6px)',
    fontSize: '0.925rem',
    fontWeight: 700,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    transition: 'background 0.2s',
  };

  return (
    <div style={{ maxWidth: 1040, margin: '0 auto', paddingBottom: 60 }}>
      {/* Header */}
      <div style={{ marginBottom: 'var(--space-xl, 28px)' }}>
        <h1 style={{ fontSize: '1.6rem', fontWeight: 800, margin: '0 0 6px', color: 'var(--color-text)' }}>
          অ্যাকাউন্ট সেটিংস (Account Settings)
        </h1>
        <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>
          আপনার অ্যাডমিন লগইন ইমেইল এবং পাসওয়ার্ড পরিবর্তন ও সুরক্ষা কনফিগারেশন পরিচালনা করুন।
        </p>
      </div>

      {isLoggingOut && (
        <div
          style={{
            padding: '16px 20px',
            background: '#ecfdf5',
            border: '1px solid #a7f3d0',
            borderRadius: 10,
            color: '#065f46',
            marginBottom: 24,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            fontSize: '0.95rem',
            fontWeight: 600,
          }}
        >
          <span style={{ fontSize: '1.3rem' }}>🔒</span>
          <span>পাসওয়ার্ড আপডেট সম্পন্ন হয়েছে! লগইন পেজে রিডাইরেক্ট করা হচ্ছে...</span>
        </div>
      )}

      {/* Grid: 2 Column Forms */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
          gap: 'var(--space-xl, 24px)',
          alignItems: 'start',
        }}
      >
        {/* ─── FORM 1: CHANGE EMAIL ─── */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: 'rgba(37,99,235,0.1)',
                color: 'var(--color-accent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.2rem',
              }}
            >
              ✉️
            </div>
            <div>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0 }}>ইমেইল পরিবর্তন</h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', margin: 0 }}>
                অ্যাডমিন প্যানেলে লগইন করার প্রধান ইমেইল এড্রেস আপডেট করুন
              </p>
            </div>
          </div>

          <form onSubmit={handleEmailSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Current Email Display */}
            <div>
              <label style={labelStyle}>বর্তমান ইমেইল (Current Email)</label>
              <div
                style={{
                  ...inputStyle,
                  background: '#f8fafc',
                  color: '#475569',
                  border: '1px dashed var(--color-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span style={{ fontWeight: 600, fontFamily: 'monospace', fontSize: '0.95rem' }}>
                  {user?.email || 'লোড হচ্ছে...'}
                </span>
                <span
                  style={{
                    fontSize: '0.7rem',
                    padding: '2px 8px',
                    borderRadius: 12,
                    background: '#e0f2fe',
                    color: '#0369a1',
                    fontWeight: 700,
                  }}
                >
                  Active Admin
                </span>
              </div>
            </div>

            {/* 1. New Email Input */}
            <div>
              <label htmlFor="new-email" style={labelStyle}>
                নতুন ইমেইল (New Email) *
              </label>
              <input
                id="new-email"
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="নতুন ইমেইল লিখুন"
                autoComplete="new-password"
                style={inputStyle}
                disabled={emailSubmitting || isLoggingOut}
              />
            </div>

            {/* 2. Confirm New Email Input */}
            <div>
              <label htmlFor="confirm-email" style={labelStyle}>
                নতুন ইমেইল নিশ্চিত করুন (Confirm New Email) *
              </label>
              <input
                id="confirm-email"
                type="email"
                required
                value={confirmEmail}
                onChange={(e) => setConfirmEmail(e.target.value)}
                placeholder="নতুন ইমেইলটি আবার লিখুন"
                autoComplete="new-password"
                style={inputStyle}
                disabled={emailSubmitting || isLoggingOut}
              />
            </div>

            {/* 3. Password for Confirmation */}
            <div>
              <label htmlFor="email-password-confirm" style={labelStyle}>
                বর্তমান পাসওয়ার্ড (নিরাপত্তা নিশ্চিতকরণ) *
              </label>
              <PasswordInput
                id="email-password-confirm"
                value={emailCurrentPassword}
                onChange={setEmailCurrentPassword}
                required
                placeholder="আপনার বর্তমান পাসওয়ার্ড দিন"
                autoComplete="new-password"
                style={inputStyle}
              />
              <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: 4, display: 'block' }}>
                অ্যাকাউন্টের সুরক্ষার জন্য বর্তমান পাসওয়ার্ড নিশ্চিত করা বাধ্যতামূলক।
              </span>
            </div>

            {emailError && (
              <div
                style={{
                  padding: '10px 14px',
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  borderRadius: 6,
                  color: 'var(--color-danger)',
                  fontSize: '0.85rem',
                }}
              >
                {emailError}
              </div>
            )}

            <button
              type="submit"
              disabled={emailSubmitting || isLoggingOut}
              style={{
                ...btnPrimary,
                opacity: emailSubmitting || isLoggingOut ? 0.7 : 1,
                cursor: emailSubmitting || isLoggingOut ? 'not-allowed' : 'pointer',
                marginTop: 4,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              {emailSubmitting && <ButtonSpinner />}
              <span>{emailSubmitting ? 'আপডেট হচ্ছে...' : 'ইমেইল আপডেট করুন'}</span>
            </button>
          </form>
        </div>

        {/* ─── FORM 2: CHANGE PASSWORD ─── */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: 'rgba(234,88,12,0.1)',
                color: '#ea580c',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.2rem',
              }}
            >
              🔑
            </div>
            <div>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0 }}>পাসওয়ার্ড পরিবর্তন</h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', margin: 0 }}>
                সুরক্ষার জন্য নিয়মিত শক্তিশালী পাসওয়ার্ড ব্যবহার করুন
              </p>
            </div>
          </div>

          <form onSubmit={handlePasswordSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Current Password */}
            <div>
              <label htmlFor="curr-password" style={labelStyle}>
                বর্তমান পাসওয়ার্ড (Current Password) *
              </label>
              <PasswordInput
                id="curr-password"
                value={currentPassword}
                onChange={setCurrentPassword}
                required
                placeholder="বর্তমান পাসওয়ার্ড লিখুন"
                autoComplete="new-password"
                style={inputStyle}
              />
            </div>

            {/* New Password */}
            <div>
              <label htmlFor="new-password" style={labelStyle}>
                নতুন পাসওয়ার্ড (New Password) *
              </label>
              <PasswordInput
                id="new-password"
                value={newPassword}
                onChange={setNewPassword}
                required
                minLength={8}
                placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)"
                autoComplete="new-password"
                style={inputStyle}
              />
              <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: 4, display: 'block' }}>
                ন্যূনতম ৮ অক্ষর, বর্ণ এবং সংখ্যার মিশ্রণ ব্যবহারের সুপারিশ করা হয়।
              </span>
            </div>

            {/* Confirm New Password */}
            <div>
              <label htmlFor="confirm-password" style={labelStyle}>
                নতুন পাসওয়ার্ড নিশ্চিত করুন (Confirm Password) *
              </label>
              <PasswordInput
                id="confirm-password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                required
                minLength={8}
                placeholder="নতুন পাসওয়ার্ডটি পুনরায় লিখুন"
                autoComplete="new-password"
                style={inputStyle}
              />
            </div>

            {passwordError && (
              <div
                style={{
                  padding: '10px 14px',
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  borderRadius: 6,
                  color: 'var(--color-danger)',
                  fontSize: '0.85rem',
                }}
              >
                {passwordError}
              </div>
            )}

            <button
              type="submit"
              disabled={passwordSubmitting || isLoggingOut}
              style={{
                ...btnPrimary,
                background: '#0f172a',
                opacity: passwordSubmitting || isLoggingOut ? 0.7 : 1,
                cursor: passwordSubmitting || isLoggingOut ? 'not-allowed' : 'pointer',
                marginTop: 4,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              {passwordSubmitting && <ButtonSpinner />}
              <span>{passwordSubmitting ? 'আপডেট হচ্ছে...' : 'পাসওয়ার্ড আপডেট করুন'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

