// Inline SVG weather icons (no assets, no icon font).
import type { TOC } from '@ember/component/template-only';
import type { Condition } from '#server/routes/generative-ui.ts';

const has = (condition: Condition | undefined, ...names: Condition[]) =>
  condition !== undefined && names.includes(condition);

const CLOUD = 'M7 19.5a4.5 4.5 0 0 1-.5-8.97 6 6 0 0 1 11.48 1.02A4 4 0 0 1 17.5 19.5H7z';

const WeatherIcon: TOC<{
  Args: { condition: Condition | undefined; size?: number };
  Element: SVGSVGElement;
}> = <template>
  <svg
    class="gx-wicon"
    viewBox="0 0 24 24"
    width={{if @size @size 24}}
    height={{if @size @size 24}}
    aria-hidden="true"
    ...attributes
  >
    {{#if (eq @condition "sunny")}}
      <g stroke="#f7b500" stroke-width="1.8" stroke-linecap="round">
        <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
      </g>
      <circle cx="12" cy="12" r="4.6" fill="#ffc83d" />
    {{else}}
      {{#if (has @condition "partly-cloudy")}}
        <g stroke="#f7b500" stroke-width="1.6" stroke-linecap="round">
          <path d="M9 2.8v1.6M3.3 8.5h1.6M4.9 4.4l1.1 1.1M13.1 4.4 12 5.5" />
        </g>
        <circle cx="9" cy="8.6" r="3.6" fill="#ffc83d" />
      {{/if}}
      <path d={{CLOUD}} fill={{if (has @condition "storm" "rain") "#9fb3c8" "#e8eef5"}} stroke="#b6c3d1" stroke-width=".6" />
      {{#if (has @condition "rain")}}
        <g stroke="#3b82f6" stroke-width="1.6" stroke-linecap="round">
          <path d="M8.5 21.2l-.6 1.4M12.5 21.2l-.6 1.4M16.5 21.2l-.6 1.4" />
        </g>
      {{else if (has @condition "storm")}}
        <path d="M12.8 17.5 10.5 21h2.2l-1.2 3 3.4-4.3h-2.3l1.4-2.2z" fill="#ffc83d" />
      {{else if (has @condition "snow")}}
        <g fill="#7cb7ff">
          <circle cx="8.5" cy="22" r="1" /><circle cx="12.5" cy="22.6" r="1" /><circle cx="16.5" cy="22" r="1" />
        </g>
      {{/if}}
    {{/if}}
  </svg>
</template>;

export default WeatherIcon;
