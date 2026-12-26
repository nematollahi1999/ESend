package auth

import (
	"strings"
	"testing"
)

func TestAPasswordIsKeptAsASaltedHash(t *testing.T) {
	one, two := hashPassword("correct-horse-battery"), hashPassword("correct-horse-battery")
	if one == two || strings.Contains(one, "correct-horse") {
		t.Fatal(one, two)
	}
	if !matches(one, "correct-horse-battery") || matches(one, "correct-horse-batter") {
		t.Fatal("the right password and no other")
	}
	if matches("", "") || matches("not a hash", "x") {
		t.Fatal("nothing matches what is no hash")
	}
}

func TestThePasswordsThatAreTaken(t *testing.T) {
	for password, refused := range map[string]bool{
		strings.Repeat("a", 9): true, strings.Repeat("a", 10): false,
		strings.Repeat("é", 128): false, strings.Repeat("a", 129): true,
	} {
		if (PasswordProblem(password) != "") != refused {
			t.Error(len(password), PasswordProblem(password))
		}
	}
}
