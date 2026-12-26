package storage

import "testing"

func TestAStoreWithAPublicAddress(t *testing.T) {
	named := func(prefix, public string) (Storage, error) {
		return Open(Config{S3: S3Config{Endpoint: "https://s3.example.com", Bucket: "b", Prefix: prefix, PublicURL: public}})
	}
	s, err := named("studio/", "https://cdn.example.com/")
	if err != nil {
		t.Fatal(err)
	}
	if got := s.(*S3).PublicBase(); got != "https://cdn.example.com/studio/" {
		t.Errorf("the public base is %q", got)
	}
	if s, _ := named("", ""); s.(*S3).PublicBase() != "" {
		t.Error("a public base where no address was given")
	}
	for _, prefix := range []string{"studio", "/studio/", "../", "a//b/", "a b/", "a?/"} {
		if _, err := named(prefix, ""); err == nil {
			t.Errorf("the prefix %q was taken", prefix)
		}
	}
	// An email client is sent there, so nothing but https will do.
	for _, public := range []string{"http://cdn.example.com", "cdn.example.com", "https://", "https://cdn.example.com?x=1", `https://cdn.example.com/"`} {
		if _, err := named("", public); err == nil {
			t.Errorf("the public address %q was taken", public)
		}
	}
	if _, err := Open(Config{Dir: t.TempDir(), S3: S3Config{PublicURL: "https://cdn.example.com"}}); err == nil {
		t.Error("a public address without a bucket was taken")
	}
}
