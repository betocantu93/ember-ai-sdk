// The `tool-bookHotel` part. The server asks for approval (`toolApproval: { bookHotel:
// 'user-approval' }`), so the part stops at `approval-requested`. Approve or Deny calls
// `@chat.addToolApprovalResponse`; the chat's `sendAutomaticallyWhen` then sends the answer back,
// the server runs (or skips) the tool, and the part moves on to `output-available` / `output-denied`.
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';
import type { PartSignature } from 'ember-ai-sdk';
import type { GenerativeUIMessage } from '#server/routes/generative-ui.ts';

export default class HotelApproval extends Component<PartSignature<GenerativeUIMessage, 'tool-bookHotel'>> {
  get part() {
    return this.args.part;
  }

  get ready() {
    return this.part.state !== 'input-streaming';
  }

  get awaitingApproval() {
    return this.part.state === 'approval-requested';
  }

  /** Approved and waiting for the server to run the tool. */
  get booking() {
    return this.part.state === 'approval-responded' && this.part.approval.approved;
  }

  get denied() {
    return (
      this.part.state === 'output-denied' ||
      (this.part.state === 'approval-responded' && !this.part.approval.approved)
    );
  }

  get confirmation() {
    return this.part.state === 'output-available' ? this.part.output.confirmation : undefined;
  }

  get total() {
    const input = this.part.input;
    if (input?.nights === undefined || input.pricePerNight === undefined) return '';
    return `${input.currency ?? ''}${input.nights * input.pricePerNight}`;
  }

  respond = (approved: boolean) => {
    if (this.part.state !== 'approval-requested') return;
    void this.args.chat?.addToolApprovalResponse({ id: this.part.approval.id, approved });
  };

  <template>
    <div class="gx-card gx-hotel {{if this.denied 'gx-hotel--denied'}}" data-testid="hotel-card">
      <div class="gx-hotel__banner">
        <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
          <path d="M3 18V7M3 14h18v4M21 14v-2.5A3.5 3.5 0 0 0 17.5 8H11v6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
          <circle cx="7" cy="11" r="1.8" fill="currentColor" />
        </svg>
        {{#if this.confirmation}}
          <span class="gx-pill gx-pill--success">Booked</span>
        {{else if this.denied}}
          <span class="gx-pill">Declined</span>
        {{else if this.awaitingApproval}}
          <span class="gx-pill gx-pill--warning">Needs your approval</span>
        {{/if}}
      </div>
      {{#if this.ready}}
        <div class="gx-hotel__body">
          <div class="gx-hotel__name">{{@part.input.hotel}}</div>
          <div class="gx-hotel__where">
            {{@part.input.area}}, {{@part.input.city}}
            <span class="gx-hotel__rating">★ {{@part.input.rating}}</span>
          </div>
          <div class="gx-hotel__price">
            <span><b>{{this.total}}</b> total</span>
            <span class="gx-hotel__muted">{{@part.input.nights}} nights · {{@part.input.currency}}{{@part.input.pricePerNight}}/night</span>
          </div>
        </div>
        <div class="gx-hotel__actions">
          {{#if this.awaitingApproval}}
            <button type="button" class="gx-btn gx-btn--primary" {{on "click" (fn this.respond true)}}>Approve booking</button>
            <button type="button" class="gx-btn gx-btn--ghost" {{on "click" (fn this.respond false)}}>Deny</button>
          {{else if this.booking}}
            <span class="gx-pending"><span class="gx-spinner"></span>Booking your room…</span>
          {{else if this.confirmation}}
            <span class="gx-done" data-testid="hotel-confirmation">
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
              Confirmation {{this.confirmation}}
            </span>
          {{else if this.denied}}
            <span class="gx-hotel__muted">You declined this booking. Nothing was charged.</span>
          {{else if (eq @part.state "output-error")}}
            <span class="gx-error-text">Booking failed: {{@part.errorText}}</span>
          {{/if}}
        </div>
      {{else}}
        <div class="gx-hotel__body">
          <div class="gx-skeleton" style="width: 55%"></div>
          <div class="gx-skeleton" style="width: 35%"></div>
        </div>
      {{/if}}
    </div>
  </template>
}
