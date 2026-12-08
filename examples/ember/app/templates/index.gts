import { EXAMPLES } from '../examples/index.ts';

<template>
  <h1>ember-ai-sdk examples</h1>
  <p>Ports of the AI SDK's official UI examples. Each one runs against the upstream route handler with a scripted mock model.</p>
  <table>
    <thead><tr><th>Example</th><th>Ports</th></tr></thead>
    <tbody>
      {{#each EXAMPLES as |example|}}
        <tr><td>{{example.title}}</td><td><code>{{example.upstream}}</code></td></tr>
      {{/each}}
    </tbody>
  </table>
</template>
