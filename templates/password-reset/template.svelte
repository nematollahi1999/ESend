<script lang="ts">
  import { Button, Container, Footer, Header, Heading, Section, Text } from '@mail/blocks';
  import { v, Var } from '@mail/core/tokens';
</script>

<Container>
  <Header />
  <Section>
    <Heading>Reset your password</Heading>
    <Text>Hi <Var name="customer.firstName" />,</Text>
    <Text>Someone asked to reset the password for your account. The link below works for <Var name="reset.expiresIn" />.</Text>
    <Button href={v('reset.url')} label="Choose a new password" width={240} />
    <Text class="mt-4 mb-4 text-sm leading-5 text-muted">
      If the button does not work, copy this address into your browser:
      <a href={v('reset.url')} class="break-all text-brand"><Var name="reset.url" /></a>
    </Text>
    <Text class="text-sm leading-5 text-muted">If you did not ask for this, you can ignore this email. Your password stays the same.</Text>
  </Section>
  <Footer>You are receiving this because you have an account with Example Hosting.</Footer>
</Container>
