import { v } from '@mail/core/tokens';

export default { version: '1.0.0', title: 'Fixture', subject: `{a} ${v('name')}} {{b}} \\${v('name')}`, preview: `{${v('name')}} {% c %}` };
