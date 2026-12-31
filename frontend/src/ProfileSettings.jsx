import { useState } from 'react';
import './profile-settings.css';

const formatRole = (role = '') => role.split('_').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');

export default function ProfileSettings({ apiUrl, accessToken, user, onProfileUpdated }) {
  const [name, setName] = useState(user?.full_name || '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function saveName(event) {
    event.preventDefault();
    const fullName = name.trim();
    setMessage('');
    setError('');
    if (!fullName) {
      setError('Enter your full name.');
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`${apiUrl}/api/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ full_name: fullName }),
      });
      if (!response.ok) throw new Error('Could not save your profile. Please try again.');
      const updated = await response.json();
      onProfileUpdated(updated);
      setName(updated.full_name);
      setMessage('Profile updated.');
    } catch (requestError) {
      setError(requestError.message || 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  }

  if (!user) return null;
  return (
    <section className="panel profile-panel">
      <div className="profile-heading">
        <h2>Personal profile</h2>
        <p>View your account details and update your display name.</p>
      </div>
      <dl className="profile-details">
        <div><dt>Email</dt><dd>{user.email}</dd></div>
        <div><dt>Role</dt><dd>{formatRole(user.role)}</dd></div>
      </dl>
      <form className="profile-form" onSubmit={saveName}>
        <label>Full name
          <input value={name} onChange={(event) => { setName(event.target.value); setMessage(''); setError(''); }}
            required maxLength={100} autoComplete="name" />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        {message && <p className="profile-success" role="status">{message}</p>}
        <button className="primary-button" type="submit" disabled={saving || name.trim() === user.full_name}>
          {saving ? 'Saving…' : 'Save profile'}
        </button>
      </form>
    </section>
  );
}
