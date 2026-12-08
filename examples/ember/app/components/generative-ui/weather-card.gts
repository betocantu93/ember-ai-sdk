// The `tool-getWeather` part: a skeleton while the model streams the tool input, a spinner while
// the tool runs, then a weather card with a 5-day forecast.
import Component from '@glimmer/component';
import { htmlSafe } from '@ember/template';
import type { PartSignature } from 'ember-ai-sdk';
import type { GenerativeUIMessage } from '#server/routes/generative-ui.ts';
import WeatherIcon from './weather-icon.gts';

const LABELS: Record<string, string> = {
  sunny: 'Sunny',
  'partly-cloudy': 'Partly cloudy',
  cloudy: 'Cloudy',
  rain: 'Light rain',
  storm: 'Thunderstorms',
  snow: 'Snow',
};

export default class WeatherCard extends Component<PartSignature<GenerativeUIMessage, 'tool-getWeather'>> {
  get weather() {
    return this.args.part.state === 'output-available' ? this.args.part.output : undefined;
  }

  get label() {
    return LABELS[this.weather?.condition ?? ''] ?? '';
  }

  /** Each day with its temperature range placed on the week's scale (for the bars). */
  get days() {
    const forecast = this.weather?.forecast ?? [];
    const min = Math.min(...forecast.map((d) => d.low));
    const max = Math.max(...forecast.map((d) => d.high));
    const span = Math.max(max - min, 1);
    return forecast.map((day) => ({
      ...day,
      style: htmlSafe(
        `--from: ${((day.low - min) / span) * 100}%; --to: ${((day.high - min) / span) * 100}%`,
      ),
    }));
  }

  <template>
    {{#if (eq @part.state "input-streaming")}}
      <div class="gx-card gx-weather gx-weather--loading" data-testid="weather-card" aria-busy="true">
        <div class="gx-skeleton" style="width: 40%"></div>
        <div class="gx-skeleton gx-skeleton--lg" style="width: 30%"></div>
        <div class="gx-skeleton" style="width: 70%"></div>
      </div>
    {{else if (eq @part.state "input-available")}}
      <div class="gx-card gx-weather gx-weather--loading" data-testid="weather-card" aria-busy="true">
        <div class="gx-pending"><span class="gx-spinner"></span>Checking {{@part.input.city}}…</div>
        <div class="gx-skeleton gx-skeleton--lg" style="width: 30%"></div>
        <div class="gx-skeleton" style="width: 70%"></div>
      </div>
    {{else if this.weather}}
      <div class="gx-card gx-weather gx-weather--{{this.weather.condition}}" data-testid="weather-card">
        <div class="gx-weather__now">
          <div>
            <div class="gx-weather__place">
              {{this.weather.city}}{{#if this.weather.country}}<span>, {{this.weather.country}}</span>{{/if}}
            </div>
            <div class="gx-weather__temp" data-testid="weather-temperature">{{this.weather.temperature}}°</div>
            <div class="gx-weather__label">{{this.label}}</div>
          </div>
          <WeatherIcon @condition={{this.weather.condition}} @size={{72}} class="gx-weather__icon" />
        </div>
        <div class="gx-weather__meta">
          <span>H {{this.weather.high}}° · L {{this.weather.low}}°</span>
          <span>Humidity {{this.weather.humidity}}%</span>
          <span>Wind {{this.weather.wind}} km/h</span>
        </div>
        <ol class="gx-forecast">
          {{#each this.days as |day|}}
            <li>
              <span class="gx-forecast__day">{{day.day}}</span>
              <WeatherIcon @condition={{day.condition}} @size={{26}} />
              <span class="gx-forecast__high">{{day.high}}°</span>
              <span class="gx-forecast__bar" style={{day.style}}><i></i></span>
              <span class="gx-forecast__low">{{day.low}}°</span>
            </li>
          {{/each}}
        </ol>
      </div>
    {{else if (eq @part.state "output-error")}}
      <div class="gx-card gx-error-card" data-testid="weather-card">
        Couldn't get the weather for {{@part.input.city}}: {{@part.errorText}}
      </div>
    {{/if}}
  </template>
}
