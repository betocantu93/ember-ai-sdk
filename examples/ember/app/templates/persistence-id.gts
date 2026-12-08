import type { TOC } from '@ember/component/template-only';
import type { UIMessage } from 'ai';
import PersistenceChat from '../examples/persistence.gts';

const PersistenceById: TOC<{ Args: { model: { id: string; messages: UIMessage[] } } }> = <template>
  {{#each (array @model) key="id" as |chat|}}
    <PersistenceChat @id={{chat.id}} @initialMessages={{chat.messages}} />
  {{/each}}
</template>;

export default PersistenceById;
