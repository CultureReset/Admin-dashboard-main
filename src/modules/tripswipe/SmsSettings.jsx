/**
 * SMS provider settings, stored as platform_settings[sms_config].
 *
 * The public site reads three popup fields (popup_enabled, popup_trigger,
 * popup_value) and from_number through GET /api/gcr/site-config
 * (gcr-api-clean #139, read by gcr-unified #61). The rest is recorded only.
 *
 * Sending works today through /api/sms/send and the blast routes, which read
 * their provider credentials from the API's environment.
 */

import { Link } from 'react-router-dom';
import { PageHeader, Notice } from '../../ui/primitives.jsx';
import { ConfigCard } from '../../components/ConfigCard.jsx';
import { endpoints } from '../../api/endpoints.js';
import { fields } from '../../lib/fields.jsx';

const schema = {
  groups: [
    {
      title: 'Provider',
      fields: [
        fields.select('provider', 'Provider', ['brevo', 'twilio', 'none'], {
          help: 'The API reads its own credentials from the environment; this only records the choice.',
        }),
        fields.bool('enabled', 'Sending enabled'),
        fields.text('sender_id', 'Sender ID', { placeholder: 'Shown as the sender' }),
        fields.tel('from_number', 'From number', {
          help: 'Also the "text us to sign up" number on the public site once the public site reads it. Leave blank to keep the built-in number.',
        }),
      ],
    },
    {
      title: 'Sign-up popup on the public Swipe page',
      fields: [
        // Defaults match what the public page does today with no setting at
        // all (popup on; guests see it after the 15-card deck, signed-in
        // visitors after 5 minutes), so the first save changes nothing.
        fields.bool('popup_enabled', 'Show the sign-up popup', { defaultValue: true }),
        fields.select(
          'popup_trigger',
          'Show it after',
          [
            { value: 'time', label: 'Minutes on the page' },
            { value: 'swipes', label: 'Number of swipes' },
          ],
          {
            defaultValue: 'time',
            help: 'Guests always see it after finishing the free deck, whichever you pick.',
          },
        ),
        fields.number('popup_value', 'How many (minutes or swipes)', {
          min: 1,
          step: 1,
          defaultValue: 5,
          help: 'Whole number. Used as minutes when the trigger is "Minutes", otherwise as swipes.',
        }),
      ],
    },
    {
      title: 'Defaults',
      fields: [
        fields.textarea('signature', 'Message signature', {
          rows: 2,
          help: 'Appended to outgoing messages.',
        }),
        fields.text('opt_out_text', 'Opt-out text', { placeholder: 'Reply STOP to opt out' }),
        fields.number('daily_cap', 'Daily send cap', { min: 0, step: 1 }),
      ],
    },
  ],
};

export default function SmsSettings() {
  return (
    <>
      <PageHeader
        title="SMS settings"
        description="Provider and sending defaults for outbound text messages."
      />

      <Notice tone="info" title="Credentials live on the server">
        The API reads its SMS credentials from environment variables — nothing secret is stored or
        editable from this dashboard. To send messages, use{' '}
        <Link to="/tripswipe/sms-blasts">SMS Blasts</Link>.
      </Notice>

      <div style={{ height: 'var(--space-4)' }} />

      <ConfigCard
        title="SMS configuration"
        schema={schema}
        getPath={() => endpoints.settings.get(endpoints.settingsKeys.smsConfig)}
        responseKeys={['value']}
      />
    </>
  );
}
