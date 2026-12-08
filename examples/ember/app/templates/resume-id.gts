import type { TOC } from '@ember/component/template-only';
import type { UIMessage } from 'ai';
import ResumeChat from '../examples/resume.gts';

const ResumeById: TOC<{ Args: { model: { id: string; messages: UIMessage[] } } }> = <template>
  {{#each (array @model) key="id" as |chat|}}
    <ResumeChat @id={{chat.id}} @autoResume={{true}} @initialMessages={{chat.messages}} />
  {{/each}}
</template>;

export default ResumeById;
