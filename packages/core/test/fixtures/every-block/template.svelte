<script lang="ts">
  import {
    Button, Column, Container, Divider, Footer, Header, Heading, Image, ItemList, Row, Section, Spacer, Text,
  } from '@mail/blocks';
  import { Each, If, v, Var } from '@mail/core/tokens';
</script>

<Container>
  <Header title="Fixture" />
  <Section class="rounded-full bg-linear-to-r from-brand to-white px-4 py-2 shadow-md sm:px-10">
    <Heading level={2}>Hello <Var name="name" /></Heading>
    <Text class="text-sm text-black/50 hover:underline">Faded</Text>
    <Text class="bg-red-500 px-2 tracking-wide text-start max-sm:text-sm">Palette</Text>
    <p class="m-0 border ps-4 dark:bg-black">متن فارسی</p>
    <Var name="note" />
  </Section>
  <Row>
    <Column width={300}><Image src={v('photo')} alt="A photo" width={300} height={100} /></Column>
    <Column width={300} class="px-4"><Text>Second</Text></Column>
  </Row>
  <Divider />
  <Spacer height={24} />
  <ItemList items="rows" columns={[{ field: 'title', label: 'Title' }]} />
  <table><tbody>
    <Each items="rows" as="row">
      <tr><td><a href={v('row.link')}><Var name="row.title" /></a>
        <If field="row.done">done{#snippet otherwise()}open{/snippet}</If></td></tr>
    </Each>
  </tbody></table>
  <Button href={v('url')} label="Open" variant="secondary" align="center" />
  <If field="flag"><Text>Flagged</Text></If>
  <Footer />
</Container>
