import type { TOC } from '@ember/component/template-only';
import ResumeChat from '../examples/resume.gts';

// a new chat per visit: the component is keyed by the generated id
const Resume: TOC<{ Args: { model: { id: string } } }> = <template>
  {{#each (array @model.id) key="@identity" as |id|}}
    <ResumeChat @id={{id}} @autoResume={{false}} />
  {{/each}}
</template>;

export default Resume;
