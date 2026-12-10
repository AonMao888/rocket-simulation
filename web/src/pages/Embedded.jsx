/**
 * Embeds one of the legacy simulator pages during the migration. The React
 * shell owns navigation; the Three.js / Blockly page runs unchanged inside.
 */
export default function Embedded({ title, file }) {
  const base = import.meta.env.DEV ? 'http://localhost:3000' : '..';
  const src = `${base}/${file}`;
  return (
    <div className="react-embed">
      <div className="react-embed-bar">
        <span>{title}</span>
        <a className="btn btn-ghost btn-sm" href={src} target="_blank" rel="noopener">Open full screen ↗</a>
      </div>
      <iframe className="react-embed-frame" src={src} title={title} />
    </div>
  );
}
