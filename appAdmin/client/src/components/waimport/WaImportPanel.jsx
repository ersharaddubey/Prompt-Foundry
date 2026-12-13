import { useState } from 'react';
import PromptReview from './PromptReview';
import ChannelsManager from './ChannelsManager';
import ImportChannel from './ImportChannel';

const TABS = [
  ['review', 'Prompts review'],
  ['channels', 'Channels / Auto-fetch'],
  ['import', 'One-time import'],
];

export default function WaImportPanel() {
  const [tab, setTab] = useState('review');
  return (
    <section className="space-y-5">
      <div className="flex gap-2 flex-wrap">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-3 py-1.5 text-sm rounded-lg border transition ${
              tab === k ? 'border-violet-500 bg-dark-700 text-white' : 'border-dark-600 text-gray-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'review' && <PromptReview />}
      {tab === 'channels' && <ChannelsManager />}
      {tab === 'import' && <ImportChannel />}
    </section>
  );
}
