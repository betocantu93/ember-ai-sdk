import type { TOC } from '@ember/component/template-only';
import ChatExample from '../examples/chat.gts';

// a new chat per id: the component is keyed by the id
const ChatById: TOC<{ Args: { model: { id: string } } }> = <template>
  {{#each (array @model.id) key="@identity" as |id|}}
    <ChatExample @id={{id}} @links={{true}} />
  {{/each}}
</template>;

export default ChatById;
