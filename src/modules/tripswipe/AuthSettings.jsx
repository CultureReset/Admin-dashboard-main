/**
 * Tourist sign-in settings, stored as platform_settings[auth_config].
 *
 * The public site reads exactly two switches, through GET /api/gcr/site-config
 * (gcr-api-clean #139, read by gcr-unified #61):
 *   email_enabled  offer email + password next to phone
 *   sms_enabled    keep the phone (SMS code) sign-in
 * With nothing saved the public site is phone-only. Phone can only be turned
 * off while email is on, so the sign-in page always has a way in.
 *
 * The other sign-in toggles this screen used to show (magic link, Google,
 * Apple, Facebook, guest, verification, session length, redirect) are not read
 * by anything, so they are no longer offered. Anything already stored under
 * those keys is kept untouched on save.
 */

import { useRef } from 'react';
import { PageHeader, Notice } from '../../ui/primitives.jsx';
import { ConfigCard } from '../../components/ConfigCard.jsx';
import { endpoints } from '../../api/endpoints.js';
import { fields } from '../../lib/fields.jsx';

const schema = {
  groups: [
    {
      title: 'Sign-in methods on the public site',
      fields: [
        fields.bool('email_enabled', 'Email + password', {
          defaultValue: false,
          help: 'Off by default: the public site is phone-only.',
        }),
        fields.bool('sms_enabled', 'Phone (SMS code)', {
          // On by default so turning email on later never removes phone by accident.
          defaultValue: true,
          validate: (value, values) =>
            value === false && values.email_enabled !== true
              ? 'Phone can only be turned off when email is on.'
              : null,
        }),
      ],
    },
  ],
};

export default function AuthSettings() {
  // Whatever is stored, so keys this form doesn't edit survive a save.
  const loaded = useRef({});

  const toFormValues = (config) => {
    loaded.current = config && typeof config === 'object' ? config : {};
    return {
      email_enabled: loaded.current.email_enabled === true || loaded.current.email_enabled === 'true',
      sms_enabled: loaded.current.sms_enabled === undefined ? true : loaded.current.sms_enabled !== false && loaded.current.sms_enabled !== 'false',
    };
  };

  const toRequestBody = (values) => ({
    ...loaded.current,
    email_enabled: values.email_enabled === true,
    sms_enabled: values.sms_enabled !== false,
  });

  return (
    <>
      <PageHeader
        title="Auth settings"
        description="Which sign-in methods the public site offers."
      />

      <Notice tone="info" title="Where auth actually lives">
        Sign-in itself is handled by <code className="mono">/api/tourist-auth</code> and by the
        GCR Supabase project. These two switches only decide which methods the public sign-in page
        shows. Phone stays on unless email is on.
      </Notice>

      <div style={{ height: 'var(--space-4)' }} />

      <ConfigCard
        title="Sign-in configuration"
        schema={schema}
        getPath={() => endpoints.settings.get(endpoints.settingsKeys.authConfig)}
        responseKeys={['value']}
        toFormValues={toFormValues}
        toRequestBody={toRequestBody}
      />
    </>
  );
}
