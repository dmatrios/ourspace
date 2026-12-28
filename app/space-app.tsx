'use client';
import './styles/auth.css';

import { AppInput, AppLabel } from './ui-fields';
import AppToast from './app-toast';
import type { Session } from '@supabase/supabase-js';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { LavenderBrand } from './lavender-ui';
import { GlassSkeleton } from './design/components';
import { GoogleCalendarAuthProvider } from './google-calendar-auth';
import { connect } from '../lib/supabase';
import Workspace from './workspace';

export default function SpaceApp() {
  const [client] = useState(connect);
  const [session, setSession] = useState<Session | null>();
  const [register, setRegister] = useState(false);
  const [forgotPassword, setForgotPassword] = useState(false);
  const [recoveringPassword, setRecoveringPassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirmation, setShowPasswordConfirmation] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((event, current) => {
      if (event === 'SIGNED_OUT') {
        try {
          for (const key of Object.keys(sessionStorage)) if (key.startsWith('ourspace:google:')) sessionStorage.removeItem(key);
        } catch { /* El navegador limita el almacenamiento. */ }
      }
      setSession(current);
      if (event === 'PASSWORD_RECOVERY') setRecoveringPassword(true);
      if (event === 'SIGNED_OUT') setRecoveringPassword(false);
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') setMessage('');
    });
    return () => data.subscription.unsubscribe();
  }, [client]);

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email')).trim();
    const password = String(form.get('password'));
    if (register && password !== String(form.get('password_confirmation'))) {
      setMessage('Las contraseñas no coinciden.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const result = register
        ? await client.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } })
        : await client.auth.signInWithPassword({ email, password });
      if (result.error) {
        const authError = result.error.message.toLowerCase();
        const emailDeliveryBlocked = register && /email[_ ]address[_ ]not[_ ]authorized/.test(authError);
        const emailRateLimited = register && /over_email_send_rate_limit|email rate limit exceeded/.test(authError);
        setMessage(emailDeliveryBlocked
          ? 'No pudimos enviar el correo de confirmación. Inténtalo más tarde.'
          : emailRateLimited
            ? 'Se alcanzó el límite temporal de correos de confirmación. Inténtalo más tarde.'
            : register ? 'No se pudo crear la cuenta. Revisa el correo y que la contraseña cumpla los requisitos.' : 'No se pudo iniciar sesión. Revisa tu correo y contraseña.');
      }
      else if (register && !result.data.session) setMessage('Revisa tu correo y abre el enlace en este navegador.');
    } catch {
      setMessage('No se pudo completar la conexión. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  async function requestPasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!client) return;
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim();
    setBusy(true); setMessage('');
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    setMessage(error ? 'No se pudo solicitar el enlace. Inténtalo de nuevo.' :
      'Si existe una cuenta con ese correo, recibirás un enlace para cambiar la contraseña.');
    setBusy(false);
  }

  async function updateRecoveredPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!client) return;
    const data = new FormData(event.currentTarget);
    const password = String(data.get('password') ?? '');
    if (password !== data.get('confirmation')) { setMessage('Las contraseñas no coinciden.'); return; }
    setBusy(true); setMessage('');
    const { error } = await client.auth.updateUser({ password });
    if (error) setMessage('No se pudo cambiar la contraseña. Revisa los requisitos e inténtalo de nuevo.');
    else {
      await client.auth.signOut();
      setRecoveringPassword(false);
      setMessage('Contraseña actualizada. Inicia sesión con la nueva contraseña.');
    }
    setBusy(false);
  }

  return (
    <div className="shell">
      <a href="#contenido" className="skip-link">Ir al contenido</a>
      {(!session || recoveringPassword) && <header className="topbar"><LavenderBrand /></header>}
      <main id="contenido" tabIndex={-1}>
        {message && <AppToast message={message} setMessage={setMessage} />}
        {!client ? (
          <section className="panel welcome">
            <h1>Prepara tu espacio</h1>
            <p>Configura la conexión con Supabase para acceder a la casa y a tus tareas.</p>
          </section>
        ) : session === undefined ? <GlassSkeleton label="Comprobando sesión" rows={[[32, 60], [48, 100], [48, 100]]} /> : recoveringPassword && session ? (
          <section className="panel welcome">
            <h1>Nueva contraseña</h1>
            <p>El enlace de recuperación ya confirmó tu identidad. Elige una contraseña nueva.</p>
            <form className="stack" onSubmit={updateRecoveredPassword}>
              <AppLabel>Contraseña nueva<AppInput type="password" name="password" minLength={8} autoComplete="new-password" required /></AppLabel>
              <AppLabel>Confirmar contraseña<AppInput type="password" name="confirmation" minLength={8} autoComplete="new-password" required /></AppLabel>
              <button disabled={busy}>Guardar contraseña</button>
            </form>
          </section>
        ) : session ? (
          <GoogleCalendarAuthProvider key={session.user.id} userId={session.user.id}>
            <Workspace key={session.user.id} client={client} userId={session.user.id} email={session.user.email ?? ''} onSignOut={async () => {
              const { error } = await client.auth.signOut();
              if (error) setMessage('No se pudo cerrar la sesión. Inténtalo de nuevo.');
            }} />
          </GoogleCalendarAuthProvider>
        ) : forgotPassword ? (
          <section className="panel welcome">
            <h1>Recupera tu cuenta</h1>
            <p>Te enviaremos un enlace para elegir una nueva contraseña.</p>
            <form className="stack" onSubmit={requestPasswordReset}>
              <AppLabel>Correo electrónico<AppInput type="email" name="email" autoComplete="email" required /></AppLabel>
              <button disabled={busy}>Enviar enlace</button>
            </form>
            <button type="button" className="text-button" onClick={() => { setForgotPassword(false); setMessage(''); }}>Volver a iniciar sesión</button>
          </section>
        ) : (
          <section className="entry">
            <div className="cabin">
              <Image src="/cabin-pixel.png" alt="" width={240} height={164} unoptimized preload />
            </div>
            <div className="panel welcome">
              <h1>{register ? 'Crea tu cuenta' : 'Entra a su casa'}</h1>
              <p>Una casa virtual para organizar su día a día juntos.</p>
              <form onSubmit={authenticate} className="stack">
                <AppLabel>Correo electrónico<AppInput name="email" type="email" autoComplete="email" spellCheck={false} required /></AppLabel>
                <AppLabel>Contraseña
                  <span className="password-field">
                    <AppInput name="password" type={showPassword ? 'text' : 'password'} minLength={register ? 8 : undefined}
                      autoComplete={register ? 'new-password' : 'current-password'} required />
                    <button type="button" className="secondary password-toggle" aria-pressed={showPassword}
                      onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Ocultar' : 'Mostrar'}</button>
                  </span>
                </AppLabel>
                {register && <>
                  <AppLabel>Confirmar contraseña
                    <span className="password-field">
                      <AppInput name="password_confirmation" type={showPasswordConfirmation ? 'text' : 'password'} minLength={8}
                        autoComplete="new-password" required />
                      <button type="button" className="secondary password-toggle" aria-pressed={showPasswordConfirmation}
                        onClick={() => setShowPasswordConfirmation(!showPasswordConfirmation)}>
                        {showPasswordConfirmation ? 'Ocultar' : 'Mostrar'}
                      </button>
                    </span>
                  </AppLabel>
                  <p className="auth-hint">Te enviaremos un enlace para confirmar tu correo antes de iniciar sesión.</p>
                </>}
                <button disabled={busy}>{busy ? 'Conectando…' : register ? 'Crear cuenta' : 'Iniciar sesión'}</button>
              </form>
              <button className="text-button" onClick={() => {
                setRegister(!register);
                setShowPassword(false);
                setShowPasswordConfirmation(false);
                setMessage('');
              }}>
                {register ? 'Ya tengo una cuenta' : 'Crear una cuenta'}
              </button>
              {!register && <button type="button" className="text-button" onClick={() => { setForgotPassword(true); setMessage(''); }}>
                Olvidé mi contraseña
              </button>}
              <Link className="text-link" href="/preview">Ver una vista previa</Link>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
