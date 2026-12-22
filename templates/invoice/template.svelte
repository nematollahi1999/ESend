<script lang="ts">
  import { Button, Column, Container, Footer, Header, Heading, ItemList, Row, Section, Text } from '@mail/blocks';
  import { If, v, Var } from '@mail/core/tokens';
</script>

<Container>
  <Header />
  <Section>
    <Heading>Invoice <Var name="invoice.number" /></Heading>
    <Text>Hi <Var name="customer.firstName" />,</Text>
    <If field="paid">
      <Text>This invoice is paid. Thank you.</Text>
      {#snippet otherwise()}
        <Text>Here is your invoice. Please pay it by <Var name="invoice.dueDate" />.</Text>
      {/snippet}
    </If>
    <ItemList
      items="items"
      columns={[
        { field: 'description', label: 'Description' },
        { field: 'amount', label: 'Amount', align: 'right' },
      ]}
    />
    <Row>
      <Column width={268}>
        <Text class="text-base leading-6 font-bold text-ink">Total</Text>
      </Column>
      <Column width={268} align="right">
        <Text class="text-base leading-6 font-bold text-ink"><Var name="invoice.total" /></Text>
      </Column>
    </Row>
    <Button href={v('invoice.url')} label="View invoice" />
  </Section>
  <Footer>You are receiving this because you have an account with Example Hosting.</Footer>
</Container>
