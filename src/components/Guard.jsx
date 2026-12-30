import React from 'react';

// If the page ever fails to draw, say so and offer a way back instead of leaving it blank.
export default class Guard extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e) { console.error(e); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="content">
        <div className="empty" role="alert">
          <h2>The dashboard could not be displayed</h2>
          <p className="muted">Your data is safe. Reload the page to open it again.</p>
          <button className="btn primary" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </main>
    );
  }
}
