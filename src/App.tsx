import { Component } from 'solid-js';
import { OctacityScene } from './components/OctacityScene';
import { SocialLinks } from './components/SocialLinks';

export const App: Component = () => {
  return (
    <>
      <OctacityScene />
      <main class="ui-overlay">
        <h1 class="brand-title">OCTACITY</h1>
        <SocialLinks />
      </main>
    </>
  );
};
