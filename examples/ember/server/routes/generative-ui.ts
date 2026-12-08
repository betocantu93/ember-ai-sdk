// Generative UI showcase (an Ember original, not a port of an upstream example).
//
// One answer streams several kinds of parts, each rendered by its own component on the client:
// reasoning, a `getWeather` tool call, a `data-itinerary` part that the `planItinerary` tool
// rewrites in place (same id) as it works, source parts, text, and a `bookHotel` tool call that
// waits for the user's approval before it runs.
import { delay } from '@ai-sdk/provider-utils';
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  tool,
  type InferUITools,
  type UIMessage,
  type UIMessageStreamWriter,
} from 'ai';
import { z } from 'zod';
import { model } from '../model.ts';
import { route } from '../router.ts';
import type { MockScript } from '../mock-model.ts';

// --- data -------------------------------------------------------------------------------------

export type Condition = 'sunny' | 'partly-cloudy' | 'cloudy' | 'rain' | 'storm' | 'snow';

export interface Weather {
  city: string;
  country: string;
  temperature: number;
  condition: Condition;
  high: number;
  low: number;
  humidity: number;
  wind: number;
  forecast: Array<{ day: string; condition: Condition; high: number; low: number }>;
}

export interface ItineraryItem {
  id: string;
  day: string;
  time: string;
  title: string;
  detail: string;
  status: 'loading' | 'done';
}

export interface Itinerary {
  city: string;
  title: string;
  /** How many stops the plan will have (the items arrive one by one). */
  total: number;
  items: ItineraryItem[];
}

interface CityInfo {
  country: string;
  temperature: number;
  condition: Condition;
  hotel: { name: string; area: string; pricePerNight: number; currency: string; rating: number };
  plan: Array<Omit<ItineraryItem, 'id' | 'status'>>;
}

const CITIES: Record<string, CityInfo> = {
  berlin: {
    country: 'Germany',
    temperature: 21,
    condition: 'partly-cloudy',
    hotel: { name: 'Hotel Spree Lofts', area: 'Friedrichshain', pricePerNight: 165, currency: '€', rating: 4.6 },
    plan: [
      { day: 'Sat', time: '10:00', title: 'Brunch at Markthalle Neun', detail: 'Kreuzberg food hall, go early for the bakeries' },
      { day: 'Sat', time: '13:00', title: 'East Side Gallery', detail: '1.3 km of murals along the Spree' },
      { day: 'Sat', time: '19:30', title: 'Dinner in Prenzlauer Berg', detail: 'Kastanienallee, then a bar on Oderberger Straße' },
      { day: 'Sun', time: '10:30', title: 'Museum Island', detail: 'Neues Museum and the bust of Nefertiti' },
      { day: 'Sun', time: '15:00', title: 'Tempelhofer Feld', detail: 'Bike the old runways if the sun holds' },
    ],
  },
  tokyo: {
    country: 'Japan',
    temperature: 26,
    condition: 'sunny',
    hotel: { name: 'Hotel Kumo', area: 'Shibuya', pricePerNight: 210, currency: '$', rating: 4.7 },
    plan: [
      { day: 'Sat', time: '08:00', title: 'Tsukiji Outer Market', detail: 'Tamagoyaki and fresh sushi for breakfast' },
      { day: 'Sat', time: '11:00', title: 'Senso-ji, Asakusa', detail: 'Tokyo’s oldest temple and Nakamise street' },
      { day: 'Sat', time: '18:00', title: 'Shibuya Sky at sunset', detail: 'Book the 17:40 slot' },
      { day: 'Sun', time: '10:00', title: 'Meiji Shrine & Harajuku', detail: 'Forest walk, then Takeshita Street' },
      { day: 'Sun', time: '16:00', title: 'Shimokitazawa', detail: 'Vintage shops and coffee' },
    ],
  },
  paris: {
    country: 'France',
    temperature: 17,
    condition: 'rain',
    hotel: { name: 'Maison Lumière', area: 'Le Marais', pricePerNight: 240, currency: '€', rating: 4.8 },
    plan: [
      { day: 'Sat', time: '09:30', title: 'Croissants in Le Marais', detail: 'Then the Place des Vosges' },
      { day: 'Sat', time: '11:00', title: 'Musée d’Orsay', detail: 'Impressionists, ideal on a rainy day' },
      { day: 'Sat', time: '20:00', title: 'Bistro dinner, Saint-Germain', detail: 'Reserve ahead' },
      { day: 'Sun', time: '10:00', title: 'Montmartre', detail: 'Sacré-Cœur and the painters’ square' },
      { day: 'Sun', time: '17:00', title: 'Seine at golden hour', detail: 'From Pont Neuf to the Louvre' },
    ],
  },
};

const CONDITIONS: Condition[] = ['sunny', 'partly-cloudy', 'cloudy', 'rain', 'storm', 'snow'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function hash(text: string): number {
  let h = 7;
  for (const char of text.toLowerCase()) h = (h * 31 + char.charCodeAt(0)) >>> 0;
  return h;
}

function titleCase(text: string): string {
  return text.replace(/\b\w/g, (c) => c.toUpperCase());
}

function cityInfo(city: string): CityInfo {
  const known = CITIES[city.toLowerCase()];
  if (known) return known;
  const h = hash(city);
  return {
    country: '',
    temperature: 12 + (h % 16),
    condition: CONDITIONS[h % 4]!,
    hotel: { name: `The ${city} Grand`, area: 'Old Town', pricePerNight: 120 + (h % 9) * 10, currency: '€', rating: 4.4 },
    plan: [
      { day: 'Sat', time: '10:00', title: `Old town walk`, detail: `The historic center of ${city}` },
      { day: 'Sat', time: '13:00', title: 'Lunch at the central market', detail: 'Local specialties' },
      { day: 'Sat', time: '19:30', title: 'Dinner with a view', detail: 'Book a table for sunset' },
      { day: 'Sun', time: '10:30', title: `The ${city} city museum`, detail: 'History and local art' },
      { day: 'Sun', time: '15:00', title: 'A walk in the park', detail: 'Coffee to go on the way' },
    ],
  };
}

export function weatherFor(city: string): Weather {
  const info = cityInfo(city);
  const h = hash(city);
  const today = new Date().getDay();
  const forecast = Array.from({ length: 5 }, (_, i) => {
    const high = info.temperature + ((h >> (i * 3)) % 7) - 3;
    return {
      day: i === 0 ? 'Today' : DAYS[(today + i + 6) % 7]!,
      condition: i === 0 ? info.condition : CONDITIONS[(h >> (i * 2)) % 5]!,
      high,
      low: high - 6 - ((h >> i) % 3),
    };
  });
  return {
    city,
    country: info.country,
    temperature: info.temperature,
    condition: info.condition,
    high: forecast[0]!.high,
    low: forecast[0]!.low,
    humidity: 40 + (h % 45),
    wind: 6 + (h % 18),
    forecast,
  };
}

// --- tools ------------------------------------------------------------------------------------

/** The tools. `planItinerary` writes `data-itinerary` parts, so it needs the stream's writer. */
export function travelTools(writer?: UIMessageStreamWriter) {
  return {
    getWeather: tool({
      description: 'Get the current weather and a 5-day forecast for a city',
      inputSchema: z.object({ city: z.string() }),
      execute: async ({ city }) => {
        await delay(900);
        return weatherFor(city);
      },
    }),
    planItinerary: tool({
      description: 'Plan a weekend itinerary for a city. Streams the plan to the user as it is drafted.',
      inputSchema: z.object({ city: z.string(), days: z.number() }),
      execute: async ({ city }, { toolCallId }) => {
        const plan = cityInfo(city).plan;
        const items: ItineraryItem[] = [];
        const write = () =>
          writer?.write({
            type: 'data-itinerary',
            id: toolCallId, // same id: each write replaces the part in place
            data: { city, title: `A weekend in ${city}`, total: plan.length, items: items.map((item) => ({ ...item })) },
          });
        for (const [i, stop] of plan.entries()) {
          items.push({ ...stop, id: `${toolCallId}-${i}`, status: 'loading' });
          write();
          await delay(450);
          items[i]!.status = 'done';
          write();
          await delay(120);
        }
        return { city, stops: plan.map((stop) => `${stop.day} ${stop.time} ${stop.title}`) };
      },
    }),
    bookHotel: tool({
      description: 'Book a hotel room. Needs the user’s approval.',
      inputSchema: z.object({
        hotel: z.string(),
        area: z.string(),
        city: z.string(),
        nights: z.number(),
        pricePerNight: z.number(),
        currency: z.string(),
        rating: z.number(),
      }),
      execute: async ({ city, hotel }) => {
        await delay(700);
        return { confirmation: `${city.slice(0, 3).toUpperCase()}-${1000 + (hash(hotel) % 9000)}`, hotel };
      },
    }),
  };
}

export type GenerativeUIMessage = UIMessage<
  never,
  { itinerary: Itinerary },
  InferUITools<ReturnType<typeof travelTools>>
>;

// --- the mock model ---------------------------------------------------------------------------

function sourcesFor(city: string) {
  const slug = encodeURIComponent(city.replace(/\s+/g, '_'));
  return [
    { url: `https://en.wikivoyage.org/wiki/${slug}`, title: `${city} travel guide` },
    { url: 'https://open-meteo.com/en/docs', title: 'Weather forecast API' },
    ...(city.toLowerCase() === 'berlin'
      ? [{ url: 'https://www.visitberlin.de/en', title: 'visitBerlin' }]
      : []),
  ];
}

function hotelCall(city: string) {
  const { hotel } = cityInfo(city);
  return {
    toolName: 'bookHotel',
    input: {
      hotel: hotel.name,
      area: hotel.area,
      city,
      nights: 2,
      pricePerNight: hotel.pricePerNight,
      currency: hotel.currency,
      rating: hotel.rating,
    },
  };
}

function cityIn(text: string): string | undefined {
  const match = /\b(?:in|to|for)\s+([A-Z][\p{L}-]+(?:\s+[A-Z][\p{L}-]+)?)/u.exec(text);
  return match ? titleCase(match[1]!) : undefined;
}

function describe(weather: Weather): string {
  const rainy = weather.forecast.find((d) => d.condition === 'rain' || d.condition === 'storm');
  return (
    `It's ${weather.temperature}°C and ${weather.condition.replace('-', ' ')} in ${weather.city} right now, ` +
    `with a high of ${weather.high}°C.` +
    (rainy ? ` Rain is likely on ${rainy.day}, so pack a light umbrella.` : ' No rain in sight this week.')
  );
}

// what the mock model does:
// - "plan a weekend in <city>": thinks, checks the weather and drafts an itinerary (both tools run in
//   parallel), cites sources, sums up and offers a hotel, which waits for your approval
// - "weather in <city>": thinks, checks the weather, answers
// - "book a hotel in <city>": asks for approval to book
// - after a booking is approved (or denied), confirms it
const script: MockScript = ({ lastUserText, toolResults }) => {
  const result = (name: string) => toolResults.findLast((r) => r.toolName === name)?.output;
  const booking = result('bookHotel') as { confirmation?: string; hotel?: string; type?: string } | undefined;
  if (booking) {
    if (booking.confirmation) {
      return {
        text: `Done! You're booked at ${booking.hotel}, confirmation ${booking.confirmation}. Have a wonderful trip.`,
      };
    }
    return { text: "No problem, I didn't book anything. Ask me again whenever you're ready." };
  }

  const weather = result('getWeather') as Weather | undefined;
  const plan = result('planItinerary') as { city: string; stops: string[] } | undefined;
  if (plan && weather) {
    return {
      sources: sourcesFor(plan.city),
      text:
        `${describe(weather)} I drafted ${plan.stops.length} stops for your weekend, with the outdoor ones ` +
        `where the forecast looks best. Shall I book you a room? I found a well-rated hotel nearby.`,
      toolCalls: [hotelCall(plan.city)],
    };
  }
  if (weather) return { sources: sourcesFor(weather.city).slice(0, 2), text: describe(weather) };

  const city = cityIn(lastUserText) ?? 'Berlin';
  if (/\b(plan|weekend|trip|itinerary)\b/i.test(lastUserText)) {
    return {
      reasoning:
        `The user wants a weekend in ${city}. Outdoor plans depend on the weather, so I'll check the ` +
        `forecast and draft the itinerary at the same time, then suggest a hotel.`,
      toolCalls: [
        { toolName: 'getWeather', input: { city } },
        { toolName: 'planItinerary', input: { city, days: 2 } },
      ],
    };
  }
  if (/\b(hotel|book|room|stay)\b/i.test(lastUserText)) {
    return {
      reasoning: `A hotel in ${city}. Booking spends the user's money, so I need their approval first.`,
      text: `Here's a room I'd recommend in ${city}. I'll book it once you approve.`,
      toolCalls: [hotelCall(city)],
    };
  }
  if (/\bweather\b/i.test(lastUserText)) {
    return {
      reasoning: `They asked about the weather in ${city}. I'll fetch the current conditions and the forecast.`,
      toolCalls: [{ toolName: 'getWeather', input: { city } }],
    };
  }
  return {
    text:
      `I'm a scripted travel assistant (a mock model, no API key needed). Try "Plan a weekend in Berlin", ` +
      `"What's the weather in Tokyo?" or "Book me a hotel in Paris".`,
  };
};

// --- the route --------------------------------------------------------------------------------

route('POST', '/api/generative-ui', async (req) => {
  const { messages } = await req.json();
  const modelMessages = await convertToModelMessages(messages);

  const stream = createUIMessageStream<GenerativeUIMessage>({
    // after an approval, the answer continues the last assistant message (same id) instead of
    // starting a new one
    originalMessages: messages,
    execute: ({ writer }) => {
      const result = streamText({
        model: model('gpt-5.4-mini', script, { chunkDelayInMs: 20 }),
        system:
          'You are a friendly travel assistant. Check the weather and plan itineraries with your tools. ' +
          'Offer to book a hotel when it fits; bookings need the user’s approval.',
        messages: modelMessages,
        tools: travelTools(writer as UIMessageStreamWriter),
        // bookHotel spends money: the client shows an approval card, and the tool runs only
        // once the user approves (the approval comes back with the next request)
        toolApproval: { bookHotel: 'user-approval' },
        stopWhen: isStepCount(5),
      });

      writer.merge(result.toUIMessageStream({ sendReasoning: true, sendSources: true }));
    },
  });

  return createUIMessageStreamResponse({ stream });
});
