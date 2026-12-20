/**
 * Kategori sayfalarının altındaki tanıtım ve "Sık Sorulan Sorular" metinleri (SEO).
 * Anahtar: kategori adresi (slug). Metin yalnızca kategorinin ilk sayfasında, filtre yokken gösterilir.
 * title / meta: kategoride panelden SEO başlığı / açıklaması girilmemişse Google'da bunlar görünür.
 */
export interface CategoryGuide {
  title?: string;
  meta?: string;
  heading: string;
  intro: string[];
  faq: Array<{ q: string; a: string }>;
}

export const CATEGORY_GUIDES: Record<string, CategoryGuide> = {
  modal: {
    title: 'Modal Cupra Kumaş - Metre Fiyatları',
    meta: "Modal cupra kumaş metre fiyatları: akışkan dökümlü, ipeksi tutumlu, nefes alan giyimlik kumaş. Elbise, etek, gömlek ve pantolon için Bursa'dan metre ile.",
    heading: 'Modal Cupra Kumaş Hakkında',
    intro: [
      'Modal cupra, yumuşak ve ipeksi tutumu, mat-parlak arası yüzeyi ve akışkan dökümüyle son yılların en çok tercih edilen giyimlik kumaşlarından biridir. Modal ve cupra (kupro) lifleri bitkisel selülozdan elde edilir; bu sayede kumaş teni rahatlatır, nefes alır ve elektriklenme yapmaz.',
      'Elbise, etek, gömlek, tunik, bol paça pantolon ve kimono gibi dökümün önemli olduğu modellerde çok güzel durur. Düz renk, dijital baskılı ve süet görünümlü modal cupra çeşitlerimizi metre ile, 0,5 metre hassasiyetle sipariş edebilirsiniz.',
    ],
    faq: [
      { q: 'Modal cupra kumaş nedir?', a: 'Modal ve cupra gibi bitkisel kaynaklı liflerin özelliklerini taşıyan, yumuşak, ipeksi tutumlu ve akışkan dökümlü bir giyimlik kumaştır. Nefes alır, tene yumuşak gelir ve dökümlü modellerde çok şık durur.' },
      { q: 'Modal cupra yazlık mı kışlık mı?', a: 'Dört mevsim kullanılabilir. Nefes alan yapısı sayesinde yazın serin tutar; ilkbahar ve sonbaharda tek başına, kışın ise içlik veya astarla rahatlıkla giyilir.' },
      { q: 'Modal cupra iç gösterir mi?', a: 'Koyu ve orta tonlarda genellikle iç göstermez. Beyaz, krem gibi çok açık renklerde astar veya iç giyim tercihine dikkat etmenizi öneririz.' },
      { q: 'Modal cupra nasıl yıkanır?', a: 'Hassas programda, 30 derecede ve benzer renklerle yıkanması önerilir. Sert sıkma ve kurutma makinesinden kaçının; ütüyü düşük ısıda, tercihen tersinden yapın.' },
    ],
  },
  keten: {
    title: 'Keten Kumaş ve Sofia Keten - Metre Fiyatları',
    meta: "Keten kumaş metre fiyatları: Sofia keten, doğal keten, keten ayrobin ve flamlı keten çeşitleri. Nefes alan yazlık kumaşlar Bursa'dan metre ile kapınızda.",
    heading: 'Keten Kumaş Hakkında',
    intro: [
      'Keten, doğal yapısı, serin tutması ve zamansız görünümüyle yaz gardırobunun vazgeçilmez kumaşıdır. Nefes alan dokusu sayesinde sıcak havalarda bile rahat ettirir; doğal, hafif flamlı yüzeyi gömlek, elbise, pantolon ve takımlara şık bir hava katar.',
      'Kategorimizde %100 doğal keten, kırışmaya daha dayanıklı Sofia keten, keten ayrobin ve flamlı keten çeşitleri bulunur. Her ürünün içerik bilgisi ürün sayfasında yer alır; ihtiyacınız kadarını metre ile sipariş edebilirsiniz.',
    ],
    faq: [
      { q: 'Sofia keten kumaş nedir?', a: 'Sofia keten, keten görünümünü daha yumuşak bir tutum ve daha az kırışan bir yapıyla birleştiren, piyasada çok tercih edilen bir keten tipi kumaştır. Elbise, takım, pantolon ve gömlekte sık kullanılır; içerik bilgisi ürün sayfasında belirtilir.' },
      { q: 'Keten kumaş yazlık mı kışlık mı?', a: 'Keten ağırlıklı olarak ilkbahar ve yaz kumaşıdır. Kalın gramajlı ve karışımlı keten çeşitleri geçiş mevsimlerinde de rahatlıkla kullanılabilir.' },
      { q: 'Keten kumaş terletir mi?', a: 'Hayır. Keten lifi havayı ve nemi iyi geçirdiği için terletmez, sıcak havada serin tutar. Karışımlı ketenlerde bu özellik karışım oranına göre değişebilir.' },
      { q: 'Keten kumaş kırışır mı?', a: 'Saf keten doğal yapısı gereği kolay kırışır; bu, ketenin karakteridir. Daha az kırışan bir kumaş istiyorsanız Sofia keten gibi karışımlı keten çeşitlerini tercih edebilirsiniz.' },
    ],
  },
  saten: {
    title: 'Saten ve Krep Saten Kumaş - Metre Fiyatları',
    meta: "Saten kumaş metre fiyatları: krep saten, asetat saten, floş saten ve cupra saten. Abiye, gömlek, etek ve şal için parlak dökümlü kumaşlar Bursa'dan.",
    heading: 'Saten Kumaş Hakkında',
    intro: [
      'Saten, bir yüzü parlak ve kaygan, dökümü akışkan olan özel bir dokuma kumaştır. Işığı yansıtan yüzeyi sayesinde abiye, gece elbisesi, gömlek, etek, bluz ve şallarda zarif ve şık bir görünüm sağlar.',
      'Krep saten, asetat saten, floş saten ve cupra saten gibi farklı tutum ve parlaklıktaki çeşitlerimizi metre ile sipariş edebilirsiniz. Daha mat bir görünüm için krep yüzünü, daha parlak bir görünüm için saten yüzünü kullanabilirsiniz.',
    ],
    faq: [
      { q: 'Krep saten kumaş nedir?', a: 'Krep saten, bir yüzü parlak saten, diğer yüzü mat ve hafif grenli krep olan çift görünümlü bir kumaştır. İki yüzü de kullanılabildiği için abiye, gömlek ve eteklerde çok tercih edilir.' },
      { q: 'Saten kumaş terletir mi?', a: 'Polyester esaslı satenler pamuk veya viskon kadar nefes almaz. Asetat ve cupra saten gibi bitkisel kaynaklı satenler daha rahat nefes alır; yazlık kullanım için bu çeşitleri öneririz.' },
      { q: 'Saten kumaş nasıl yıkanır ve ütülenir?', a: 'Hassas programda, düşük derecede yıkanmalı ve sıkılmadan kurutulmalıdır. Ütüyü düşük ısıda ve tersinden yapmak parlaklığın korunmasını sağlar.' },
    ],
  },
  'krep-kumaslar': {
    title: 'Krep Kumaş Çeşitleri - Dabıl Krep, Kumlu Krep Metre Fiyatları',
    meta: "Krep kumaş metre fiyatları: ithal dabıl krep, kumlu krep, krep şifon ve desenli krep çeşitleri. Dökümlü, az kırışan giyimlik kumaşlar Bursa'dan metre ile.",
    heading: 'Krep Kumaş Hakkında',
    intro: [
      'Krep, bükümlü ipliklerle dokunan, yüzeyi hafif grenli (pütürlü) ve dökümü güzel bir giyimlik kumaştır. Az kırışması, kolay bakımı ve vücuda güzel oturmasıyla elbise, etek, pantolon, ceket, tunik ve tesettür giyimde en çok kullanılan kumaşlardandır.',
      'Krep ailesinde kalın ve dökümlü ithal dabıl krep, kum dokulu kumlu krep, hafif ve tül gibi krep şifon ile desenli krep çeşitleri bulunur. Krep kumaşlarımızı metre ile, 0,5 metre hassasiyetle sipariş edebilirsiniz.',
    ],
    faq: [
      { q: 'Dabıl krep (double krep) kumaş nedir?', a: 'Dabıl krep, normal krepe göre daha kalın ve ağır, iki katlı görünümlü, çok dökümlü bir kreptir. Kalınlığı sayesinde çoğu modelde astar gerektirmez; ceket, pantolon, elbise ve takımlarda sık kullanılır.' },
      { q: 'Krep kumaş iç gösterir mi?', a: 'Dabıl krep ve kumlu krep gibi orta-kalın krepler genellikle iç göstermez. Krep şifon gibi ince çeşitler yarı şeffaftır ve astarla kullanılır.' },
      { q: 'Krep kumaş kırışır mı?', a: 'Krep, grenli yüzeyi ve bükümlü iplik yapısı sayesinde az kırışan kumaşlar arasındadır. Bu nedenle seyahatte ve günlük kullanımda pratiktir.' },
    ],
  },
  nevresimlik: {
    title: 'Nevresimlik Kumaş - Ranforce ve Poplin Metre Fiyatları',
    meta: "Nevresimlik kumaş metre fiyatları: %100 pamuk ranforce, poplin ve desenli nevresimlik kumaşlar. Nevresim takımı, çarşaf ve yastık kılıfı için Bursa'dan metre ile.",
    heading: 'Nevresimlik Kumaş Hakkında',
    intro: [
      'Nevresimlik kumaşlar; nevresim takımı, çarşaf, yastık kılıfı, pike ve çeyiz dikimi için özel olarak dokunan, sık dokulu, yumuşak ve sık yıkamaya dayanıklı kumaşlardır. Kategorimizdeki ranforce ve poplin nevresimlikler pamuklu yapıları sayesinde teni rahatlatır ve nefes alır.',
      'Çiçekli, geometrik, ekose ve çocuk desenleri dahil geniş desen seçeneğimizi metre ile sipariş edebilirsiniz. Kumaşın eni ürün sayfasında yazar; nevresim ölçünüze göre metre hesabı yapmakta zorlanırsanız bize ulaşabilirsiniz.',
    ],
    faq: [
      { q: 'Ranforce kumaş ne demek?', a: 'Ranforce, pamuk ipliklerinin sık ve düz örgüyle dokunduğu, yumuşak, dayanıklı ve nefes alan bir nevresimlik kumaştır. Sık yıkamaya dayanıklı olduğu için nevresim, çarşaf ve yastık kılıfında en çok tercih edilen kumaştır.' },
      { q: 'Ranforce kumaştaki tel sayısı ne anlama gelir?', a: 'Tel sayısı, kumaşın belirli bir alanındaki iplik sıklığını ifade eder. Tel sayısı yükseldikçe kumaş daha sık, daha pürüzsüz ve daha dayanıklı olur.' },
      { q: 'Ranforce ile poplin arasındaki fark nedir?', a: 'İkisi de sık dokunan pamuklu kumaşlardır. Poplin daha ince ve hafif parlak yüzeyli, ranforce ise biraz daha dolgun ve mat dokuludur. Her ikisi de nevresimlik olarak rahatlıkla kullanılır.' },
      { q: 'Nevresimlik kumaş yıkamada çeker mi?', a: 'Pamuklu kumaşlar ilk yıkamada bir miktar çekebilir. Dikimden önce kumaşı bir kez yıkamanızı veya hesaplarken küçük bir pay bırakmanızı öneririz.' },
    ],
  },
  'ithal-viskon': {
    title: 'Viskon Kumaş - İthal Viskon Metre Fiyatları',
    meta: "Viskon kumaş metre fiyatları: ithal viskon, vual viskon, desenli ve düz renk viskon çeşitleri. Yazlık elbise, etek ve gömlek için nefes alan kumaşlar Bursa'dan.",
    heading: 'Viskon Kumaş Hakkında',
    intro: [
      'Viskon, ağaç hamurundan elde edilen selülozun lif haline getirilmesiyle üretilen, pamuk gibi nefes alan ve ipek gibi dökümlü bir kumaştır. Teni rahatlatan, serin tutan yapısıyla yazlık elbise, etek, gömlek, tunik, şalvar ve pijama dikiminde en sevilen kumaşların başında gelir.',
      'Çiçekli, desenli, düz renk ithal viskon ve ince vual viskon çeşitlerimizi metre ile sipariş edebilirsiniz. Canlı renkleri ve yumuşak tutumuyla viskon, hem günlük hem şık modeller için idealdir.',
    ],
    faq: [
      { q: 'Viskon kumaş nedir?', a: 'Viskon, selüloz kaynaklı yarı sentetik (rejenere) bir liftir. Pamuk gibi nefes alır, ipek gibi akışkan dökülür ve tene yumuşak gelir. Özellikle yazlık giyimde çok tercih edilir.' },
      { q: 'Viskon kumaş çeker mi?', a: 'Viskon ilk yıkamada bir miktar çekebilir. Soğuk veya 30 derecede, hassas programda yıkamanızı; dikimden önce kumaşı bir kez yıkamanızı öneririz.' },
      { q: 'Viskon kumaş terletir mi?', a: 'Hayır. Viskon nemi iyi emer ve nefes alır; bu nedenle sıcak havalarda serin tutar ve terletmez.' },
      { q: 'Vual viskon nedir?', a: 'Vual viskon, ince ve hafif dokunmuş, hafif şeffaflığı olan bir viskon çeşididir. Yazlık bluz, gömlek, elbise ve şallarda kullanılır; açık renklerde astar önerilir.' },
    ],
  },
  'ayrobin-kumaslar': {
    title: 'Ayrobin Kumaş - İthal ve Yerli Ayrobin Metre Fiyatları',
    meta: "Ayrobin kumaş metre fiyatları: ithal ayrobin, viskon ayrobin ve keten ayrobin çeşitleri. Hafif, havadar, yazlık giyimlik kumaşlar Bursa'dan metre ile.",
    heading: 'Ayrobin Kumaş Hakkında',
    intro: [
      'Ayrobin, hafif ve havadar yapısıyla bilinen, yazlık giyimde çok tercih edilen dökümlü bir kumaş tipidir. Viskon, keten ve pamuk karışımlı çeşitleri bulunur; yüzeyindeki ince doku kumaşa doğal ve şık bir görünüm kazandırır.',
      'Elbise, gömlek, etek, tunik ve bol kesim pantolonlarda rahat ve serin bir kullanım sunar. İthal ayrobin, viskon ayrobin ve keten ayrobin çeşitlerimizi metre ile sipariş edebilirsiniz.',
    ],
    faq: [
      { q: 'Ayrobin kumaş nedir?', a: 'Ayrobin, hafif, havadar ve dökümlü yapısıyla yazlık giyimde kullanılan bir kumaş tipidir. Viskon, keten veya pamuk karışımlı olarak üretilir; içerik bilgisi ürün sayfasında belirtilir.' },
      { q: 'Ayrobin kumaş yazlık mı?', a: 'Evet. Hafif ve nefes alan yapısı sayesinde ilkbahar ve yaz aylarında rahatlıkla kullanılır.' },
      { q: 'Ayrobin kumaş kırışır mı?', a: 'Kırışma oranı içeriğe göre değişir. Keten karışımlı ayrobinler daha kolay kırışır; viskon ayrobinler daha yumuşak dökülür ve ütüyle kolayca düzelir.' },
    ],
  },
  'oduncu-kumaslar': {
    title: 'Oduncu Kumaş - Ekose Gömleklik Metre Fiyatları',
    meta: "Oduncu kumaş metre fiyatları: ekose desenli, pamuklu ve yün karışımlı oduncu kumaşlar. Oduncu gömleği, gömlek ceket ve pijama için Bursa'dan metre ile.",
    heading: 'Oduncu Kumaş Hakkında',
    intro: [
      'Oduncu kumaş, kareli (ekose) desenleri ve hafif tüylü (şardonlu) yüzeyiyle tanınan, sıcak tutan bir gömleklik kumaştır. Adını klasik oduncu gömleklerinden alır; günlük ve rahat kombinlerin vazgeçilmezidir.',
      'Oduncu gömleği, gömlek ceket, pijama, etek ve çocuk giyiminde kullanılır. Pamuklu ve yün karışımlı oduncu kumaş çeşitlerimizi metre ile sipariş edebilirsiniz.',
    ],
    faq: [
      { q: 'Oduncu kumaş nedir?', a: 'Oduncu kumaş, genellikle ekose (kareli) desenli, pamuklu veya yün karışımlı, yüzeyi hafif fırçalanmış, sıcak tutan bir gömleklik kumaştır.' },
      { q: 'Oduncu kumaş hangi mevsimde giyilir?', a: 'Sonbahar ve kış aylarında, ayrıca serin yaz akşamlarında rahatlıkla giyilir. İnce gramajlı olanlar ilkbaharda da kullanılabilir.' },
      { q: 'Oduncu kumaştan ne dikilir?', a: 'En çok oduncu gömleği ve gömlek ceket dikilir. Bunun yanında pijama takımı, etek, yelek ve çocuk giysileri için de idealdir.' },
    ],
  },
  kadife: {
    title: 'Kadife Kumaş - Fitilli ve Döşemelik Kadife Metre Fiyatları',
    meta: "Kadife kumaş metre fiyatları: ithal kadife, fitilli kadife, ipek kadife ve döşemelik kadife çeşitleri. Elbise, abiye ve döşeme için Bursa'dan metre ile.",
    heading: 'Kadife Kumaş Hakkında',
    intro: [
      'Kadife, yüzeyindeki kısa ve yoğun havlar sayesinde yumuşak dokunuşlu, ışıkla renk derinliği kazanan, şık ve sıcak bir kumaştır. Hem giyimde hem ev dekorasyonunda lüks ve zarif bir görünüm sağlar.',
      'Elbise, abiye, ceket, pantolon ve etek için giyimlik kadifelerimizi; koltuk, puf ve yastık için döşemelik kadifelerimizi metre ile sipariş edebilirsiniz. Kategoride fitilli kadife, ipek kadife ve desenli ithal kadife çeşitleri de bulunur.',
    ],
    faq: [
      { q: 'Kadife kumaş kışlık mı?', a: 'Kadife yoğun havlı yapısıyla sıcak tutar ve ağırlıklı olarak sonbahar-kış kumaşıdır. İnce ve ipeksi kadifeler özel davetlerde her mevsim kullanılabilir.' },
      { q: 'Fitilli kadife nedir?', a: 'Fitilli kadife, yüzeyinde boylu boyunca uzanan havlı çizgiler (fitiller) bulunan kadife türüdür. Pantolon, ceket, gömlek ve çocuk giyiminde sık kullanılır.' },
      { q: 'Kadife kumaş nasıl temizlenir?', a: 'Giyimlik kadifeler hassas programda, tersinden ve düşük derecede yıkanmalıdır. Havların ezilmemesi için doğrudan ütü yerine buhar kullanılması önerilir.' },
    ],
  },
  kase: {
    title: 'Kaşe Kumaş - İthal Yün Kaşe Metre Fiyatları',
    meta: "Kaşe kumaş metre fiyatları: ithal kaşe, yün kaşe ve kaşmir kaşe çeşitleri. Kaban, palto ve ceket için sıcak tutan kumaşlar Bursa'dan metre ile.",
    heading: 'Kaşe Kumaş Hakkında',
    intro: [
      'Kaşe, yün veya yün karışımlı, yüzeyi yoğun ve hafif keçemsi, kalın ve sıcak tutan bir kumaştır. Duruşlu yapısı sayesinde kaban, palto, kap ve ceket gibi dış giyim modellerinde formunu korur.',
      'İthal kaşe, yün kaşe ve kaşmir dokulu kaşe çeşitlerimizi metre ile sipariş edebilirsiniz. Kış gardırobunuz için uzun ömürlü ve şık bir dış giyim dikmek isteyenler için idealdir.',
    ],
    faq: [
      { q: 'Kaşe kumaş nedir?', a: 'Kaşe, yün veya yün karışımlı liflerden üretilen, yoğun ve kalın dokulu, sıcak tutan bir kumaştır. En çok kaban, palto ve ceket dikiminde kullanılır.' },
      { q: 'Kaşe kumaştan ne dikilir?', a: 'Kaban, palto, kap, panço, ceket ve kalın etekler için idealdir. Duruşlu yapısı sayesinde modelin formunu korur.' },
      { q: 'Kaşe kumaş nasıl temizlenir?', a: 'Yün içeriği nedeniyle kuru temizleme veya yün programında soğuk yıkama önerilir. Sıcak yıkama ve kurutma makinesi kumaşın çekmesine yol açabilir.' },
    ],
  },
  gofre: {
    title: 'Gofre Kumaş - Metre Fiyatları',
    meta: "Gofre kumaş metre fiyatları: kabartmalı, petek ve kare dokulu gofre kumaş çeşitleri. Elbise, takım ve bluz için az kırışan kumaşlar Bursa'dan metre ile.",
    heading: 'Gofre Kumaş Hakkında',
    intro: [
      'Gofre, yüzeyinde kabartmalı petek, kare veya çizgi dokusu bulunan, üç boyutlu görünümlü bir kumaştır. Bu doku sayesinde kumaş az kırışır, ütü gerektirmez ve hareketli, modern bir görünüm sağlar.',
      'Elbise, takım, bluz, etek ve bol kesim pantolonlarda sık kullanılır. Düz renk ve desenli gofre çeşitlerimizi metre ile sipariş edebilirsiniz.',
    ],
    faq: [
      { q: 'Gofre kumaş nedir?', a: 'Gofre, yüzeyinde kabartmalı (petek, kare veya çizgi) doku bulunan bir kumaştır. Bu kabartmalar özel dokuma veya ısıl işlemle oluşturulur.' },
      { q: 'Gofre kumaş kırışır mı?', a: 'Hayır, kabartmalı dokusu sayesinde gofre çok az kırışır ve genellikle ütü gerektirmez. Bu yüzden seyahat ve günlük kullanım için pratiktir.' },
      { q: 'Gofre kumaş yazlık mı?', a: 'İnce gofreler yaz aylarında, daha kalın gofreler ise geçiş mevsimlerinde rahatlıkla kullanılır.' },
    ],
  },
  sonil: {
    title: 'Şönil Kumaş - Jakarlı Şönil Metre Fiyatları',
    meta: "Şönil kumaş metre fiyatları: jakarlı şönil ve döşemelik şönil çeşitleri. Koltuk, puf, yastık ve giyim için yumuşak dokulu kumaşlar Bursa'dan metre ile.",
    heading: 'Şönil Kumaş Hakkında',
    intro: [
      'Şönil, tırtıl görünümlü şönil iplikleriyle dokunan, kadifemsi yumuşak dokunuşlu ve dolgun bir kumaştır. Jakarlı şönil çeşitlerinde desen, kumaşın dokusuna işlenir ve zengin, şık bir görünüm sağlar.',
      'Koltuk, puf, sandalye döşemesi, yastık ve örtülerde, ayrıca ceket ve yelek gibi giyim ürünlerinde kullanılır. Şönil kumaşlarımızı metre ile sipariş edebilirsiniz.',
    ],
    faq: [
      { q: 'Şönil kumaş nedir?', a: 'Şönil, tırtıl görünümlü, havlı şönil iplikleriyle dokunan, yumuşak ve kadifemsi dokulu bir kumaştır. Hem döşemelikte hem giyimde kullanılır.' },
      { q: 'Jakarlı şönil ne demek?', a: 'Jakarlı şönil, desenin baskıyla değil dokuma sırasında kumaşa işlendiği şönil çeşididir. Desen kumaşın bir parçası olduğu için uzun ömürlüdür.' },
      { q: 'Şönil kumaş döşemelik olarak dayanıklı mı?', a: 'Evet, şönil dolgun dokusu sayesinde döşemelikte sık tercih edilir. Uzun ömür için düzenli süpürge ile temizlenmesi ve doğrudan güneş ışığından korunması önerilir.' },
    ],
  },
  'poly-viskon': {
    title: 'Polyviskon Kumaş - Metre Fiyatları',
    meta: "Polyviskon kumaş metre fiyatları: pantolon, takım elbise, etek ve yelek için az kırışan, dayanıklı polyviskon çeşitleri Bursa'dan metre ile.",
    heading: 'Polyviskon Kumaş Hakkında',
    intro: [
      'Polyviskon, polyester ve viskon liflerinin karışımından oluşan bir kumaştır. Polyester kumaşa dayanıklılık ve az kırışma özelliği, viskon ise yumuşaklık ve güzel bir döküm kazandırır.',
      'Pantolon, takım elbise, etek, yelek, ceket ve okul forması gibi düzgün durması gereken modellerde çok tercih edilir. Düz, çizgili, kareli ve yün efektli polyviskon çeşitlerimizi metre ile sipariş edebilirsiniz.',
    ],
    faq: [
      { q: 'Polyviskon kumaş nedir?', a: 'Polyviskon, polyester ve viskon karışımlı bir kumaştır. Polyester sayesinde dayanıklı ve az kırışan, viskon sayesinde yumuşak ve dökümlüdür.' },
      { q: 'Polyviskon kumaş kırışır mı?', a: 'Polyester içeriği sayesinde az kırışır ve formunu iyi korur. Bu yüzden pantolon ve takım elbiselerde çok tercih edilir.' },
      { q: 'Polyviskon yazlık mı kışlık mı?', a: 'Dört mevsim kullanılabilir. İnce gramajlı olanlar yaz, yün efektli ve kalın olanlar sonbahar-kış için uygundur.' },
    ],
  },
  'tul-perde': {
    title: 'Tül Perde Kumaşı - Bambu ve Çelik Tül Metre Fiyatları',
    meta: "Tül perde kumaşı metre fiyatları: bambu tül, ipek bambu tül, çelik tül ve keten tül çeşitleri. Perdenizi metre ile, Bursa'dan kapınıza.",
    heading: 'Tül Perde Kumaşı Hakkında',
    intro: [
      'Tül perde, odaya gün ışığını yumuşatarak alan, mahremiyet sağlayan ve mekâna ferahlık katan ince, hafif perde kumaşıdır. Bambu tül, ipek bambu tül, çelik tül ve keten tül gibi farklı doku ve parlaklıktaki çeşitler, her dekorasyon tarzına uyum sağlar.',
      'Tül perde kumaşlarımızı metre ile sipariş edebilir, perdenizi kendi ölçünüze göre diktirebilirsiniz. Ürün sayfalarında kumaşın boyu (yüksekliği) ve özellikleri yer alır.',
    ],
    faq: [
      { q: 'Tül perde için kaç metre kumaş almalıyım?', a: 'Pileli ve dolgun bir görünüm için genellikle pencere veya korniş genişliğinin 2 ile 3 katı kumaş alınır. Daha sade bir görünüm için 2 kat yeterlidir.' },
      { q: 'Bambu tül nedir?', a: 'Bambu tül, bambu görünümlü, yumuşak dökümlü ve hafif dokulu bir tül perde çeşididir. Doğal ve sıcak bir görünüm sağladığı için salon ve yatak odalarında sık kullanılır.' },
      { q: 'Tül perde nasıl yıkanır?', a: 'Hassas programda, 30 derecede, az deterjanla ve düşük devirde sıkılarak yıkanması önerilir. Nemliyken asılırsa ütü gerektirmeden düzelir.' },
    ],
  },
  dosemelik: {
    title: 'Döşemelik Kumaş - Metre Fiyatları',
    meta: "Döşemelik kumaş metre fiyatları: şönil, kadife ve dokulu döşemelik kumaşlar. Koltuk, kanepe, sandalye ve puf için dayanıklı kumaşlar Bursa'dan metre ile.",
    heading: 'Döşemelik Kumaş Hakkında',
    intro: [
      'Döşemelik kumaşlar; koltuk, kanepe, sandalye, puf, berjer ve yatak başlığı gibi mobilyaların kaplanması için üretilen, sık kullanıma ve sürtünmeye dayanıklı kumaşlardır. Doğru döşemelik kumaş, mobilyanızın hem görünümünü hem ömrünü belirler.',
      'Şönil, kadife ve dokulu döşemelik kumaş çeşitlerimizi metre ile sipariş edebilirsiniz. Renk ve doku seçerken odanın ışığını ve mobilyanın kullanım sıklığını göz önünde bulundurmanızı öneririz.',
    ],
    faq: [
      { q: 'Koltuk döşemek için hangi kumaş iyidir?', a: 'Sık kullanılan koltuklarda şönil ve döşemelik kadife gibi dolgun, sürtünmeye dayanıklı kumaşlar önerilir. Evcil hayvan veya çocuk olan evlerde koyu ve desenli tonlar daha pratiktir.' },
      { q: 'Koltuk döşemesi için kaç metre kumaş gerekir?', a: 'Mobilyanın ölçüsüne ve kumaşın enine göre değişir. Ölçüyü döşemecinizden almanızı, desenli kumaşlarda desen eşleştirmesi için biraz fazla pay bırakmanızı öneririz.' },
      { q: 'Döşemelik kumaş nasıl temizlenir?', a: 'Düzenli olarak süpürgeyle tozunun alınması ve lekelerin nemli bezle, ovalamadan silinmesi önerilir. Doğrudan güneş ışığı renk solmasına yol açabilir.' },
    ],
  },
  muslin: {
    title: 'Müslin Kumaş - Çift Kat Müslin Metre Fiyatları',
    meta: "Müslin kumaş metre fiyatları: %100 pamuk tek kat ve çift kat müslin çeşitleri. Bebek örtüsü, gömlek, elbise ve pijama için Bursa'dan metre ile.",
    heading: 'Müslin Kumaş Hakkında',
    intro: [
      'Müslin, %100 pamuktan, ince ve gevşek dokunan, hafif, yumuşak ve çok iyi nefes alan bir kumaştır. Doğal buruşuk görünümü ütü gerektirmez; yıkandıkça daha da yumuşar.',
      'Çift kat müslin, iki ince müslin katının birbirine tutturulmasıyla elde edilir ve daha dolgun bir tutum sağlar. Bebek örtüsü ve battaniyesi, yazlık gömlek, elbise, pijama ve şal dikimi için müslin kumaşlarımızı metre ile sipariş edebilirsiniz.',
    ],
    faq: [
      { q: 'Müslin kumaş nedir?', a: 'Müslin, %100 pamuktan üretilen, ince, hafif ve gevşek dokulu bir kumaştır. Nefes alan ve yumuşak yapısıyla bebek ürünleri ve yazlık giyimde çok tercih edilir.' },
      { q: 'Çift kat müslin ne demek?', a: 'Çift kat müslin, iki ince müslin katmanının belirli noktalardan birbirine tutturulmasıyla oluşan kumaştır. Tek kata göre daha dolgun ve az şeffaftır.' },
      { q: 'Müslin kumaş çeker mi?', a: 'Pamuklu olduğu için ilk yıkamada bir miktar çekebilir. Dikimden önce bir kez yıkamanızı öneririz.' },
    ],
  },
  tensel: {
    title: 'Tensel Kumaş - Metre Fiyatları',
    meta: "Tensel kumaş metre fiyatları: tensel kot, floş tensel ve tensel cupra çeşitleri. Gömlek, elbise ve pantolon için yumuşak, nefes alan kumaşlar Bursa'dan.",
    heading: 'Tensel Kumaş Hakkında',
    intro: [
      'Tensel (Tencel / lyocell), ağaç selülozundan elde edilen, çok yumuşak, nefes alan ve teni rahatlatan bir kumaştır. Nemi iyi emer, serin tutar ve kot görünümlü çeşitleri bile ince ve rahat bir tutum sunar.',
      'Gömlek, elbise, etek, pantolon, tulum ve trençkot gibi modellerde kullanılır. Tensel kot, floş tensel ve tensel cupra çeşitlerimizi metre ile sipariş edebilirsiniz.',
    ],
    faq: [
      { q: 'Tensel kumaş nedir?', a: 'Tensel, ağaç selülozundan üretilen lyocell lifinden dokunan, yumuşak, dökümlü ve nefes alan bir kumaştır. Teni rahatlatır ve terletmez.' },
      { q: 'Tensel kot nedir?', a: 'Tensel kot, kot (denim) görünümünü tensel lifinin yumuşaklığıyla birleştiren kumaştır. Klasik kota göre daha ince, dökümlü ve serin tutar.' },
      { q: 'Tensel kumaş nasıl yıkanır?', a: 'Hassas programda, 30 derecede ve tersinden yıkanması önerilir. Sert sıkma ve kurutma makinesinden kaçının.' },
    ],
  },
};

export function getCategoryGuide(slug: string | undefined | null): CategoryGuide | undefined {
  if (!slug) return undefined;
  return CATEGORY_GUIDES[slug];
}
