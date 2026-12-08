import { EXAMPLES } from '../examples/index.ts';

const base = import.meta.env.BASE_URL;
const listed = EXAMPLES.filter((example) => !example.path.includes(':'));

<template>
  <div class="layout ai-demo ai-app">
    <nav class="sidebar">
      <a href={{base}} class="brand">ember-ai-sdk examples</a>
      <ul>
        {{#each listed as |example|}}
          <li><a href="{{base}}{{example.route}}">{{example.title}}</a></li>
        {{/each}}
      </ul>
      <p class="muted small">No API key needed: answers come from a scripted mock model.</p>
    </nav>
    <section class="content">{{outlet}}</section>
  </div>
</template>
