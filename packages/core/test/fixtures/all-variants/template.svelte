<!-- Every block in every one of its looks, so that a change to any of them is seen. -->
<script lang="ts">
  import {
    Button, Cell, CodeBox, Column, Container, Detail, Details, Divider, Footer, Header, Heading, Image,
    ItemList, LinkList, LinkNote, Notice, Row, Section, Spacer, TableHead, Text,
  } from '@mail/blocks';
  import { v, Var } from '@mail/core/tokens';

  const tones = ['normal', 'label', 'bold', 'mono', 'mono-bold', 'good', 'warning'] as const;
</script>

<Container>
  <Header badge="Badge" />
  <Section>
    <Heading>One <Var name="name" /></Heading>
    <Heading level={2} align="center">Two</Heading>
    <Heading level={3} align="right">Three</Heading>
    <Text>Body</Text>
    <Text variant="tight">Tight</Text>
    <Text variant="strong">Strong</Text>
    <Text variant="total" align="right">Total</Text>
    <Text variant="small" align="center">Small</Text>
    <CodeBox caption="CAPTION">123456</CodeBox>
    <Details title="Details">
      <Detail label="First" first>Value</Detail>
      <Detail label="Linked" tone="mono" href={v('url')}>Value</Detail>
    </Details>
    <Details>
      <TableHead columns={[{ label: 'Name', tone: 'label' }, { label: 'Amount', align: 'right' }]} />
      {#each tones as tone (tone)}
        <tr><Cell {tone} narrow line>{tone}</Cell><Cell {tone} align="center" line>value</Cell></tr>
      {/each}
    </Details>
    <ItemList title="Lines" items="rows" columns={[{ field: 'title', label: 'Title' }, { field: 'price', label: 'Price', align: 'right' }]} />
    <Notice>Note <Var name="name" /></Notice>
    <Notice variant="tint" title="Tint" extraTitle="More">Words{#snippet extra()}Extra{/snippet}</Notice>
    <Notice variant="help" title="Help" href={v('url')} linkLabel="Ask us">Words</Notice>
    <Notice variant="danger" title="DANGER" extraTitle="More">Words{#snippet extra()}Extra{/snippet}</Notice>
    <LinkList links={[{ label: 'One', href: 'https://example.com/1' }, { label: 'Two', href: v('url') }]}>
      {#snippet note()}
        <LinkNote title="Note" href={v('url')} linkLabel="Read">Words</LinkNote>
      {/snippet}
    </LinkList>
    <Button href={v('url')} label="Primary" />
    <Button href={v('url')} label="Secondary" variant="secondary" align="left" />
    <Image src="https://example.com/a.png" alt="A" width={300} />
    <Divider />
    <Spacer />
    <Row>
      <Column width={299}><Text>Left</Text></Column>
      <Column width={299} align="right"><Text>Right</Text></Column>
    </Row>
    <Row>
      <Column width={199}><Text>a</Text></Column>
      <Column width={200} align="center"><Text>b</Text></Column>
      <Column width={199}><Text>c</Text></Column>
    </Row>
  </Section>
  {#snippet footer()}<Footer>An extra line.</Footer>{/snippet}
</Container>
