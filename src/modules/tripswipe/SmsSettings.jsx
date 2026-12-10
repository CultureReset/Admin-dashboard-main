/**
 * SMS provider settings.
 *
 * Stored under platform_settings key sms_config (GET/PUT /api/admin/settings/sms_config).
 * The public GET /api/admin/sms-config exposes only the popup_* fields.
 *
 * Sending works today through /api/sms/send and the blast routes, which read
 * their provider credentials from the API's environment.
 */

import { Link } from 'react-router-dom';
import { PageHeader, Notice } from '../../ui/primitives.jsx';
import { ConfigCard } from '../../components/ConfigCard.jsx';
import { endpoints } from '../../api/endpoints.js';
import { fields } from '../../lib/fields.jsx';
import { preserveUnknownKeys } from './preserveConfig.js';

const preserve = preserveUnknownKeys();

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
        fields.tel('from_number', 'From number'),
      ],
    },
    {
      title: 'Text-me prompt (Trip Swipe site)',
      description: 'Served publicly by GET /api/admin/sms-config; only these three fields are exposed.',
      fields: [
        fields.bool('popup_enabled', 'Show the text-me prompt'),
        fields.text('popup_trigger', 'Trigger', { help: 'What makes the prompt appear (as the Trip Swipe site defines it).' }),
        fields.text('popup_value', 'Trigger value'),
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
        toFormValues={preserve.toFormValues}
        toRequestBody={preserve.toRequestBody}
      />
    </>
  );
}
