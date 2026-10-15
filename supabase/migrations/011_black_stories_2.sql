-- Edição Black Stories 2, transcrita das 50 cartas fornecidas pelo usuário.
insert into public.editions
  (id, title, description, category, age_rating, status, card_front_color, card_back_color)
values
  ('44444444-4444-4444-8444-444444444444', 'Black Stories 2', 'Cinquenta enigmas macabros da edição Black Stories 2.', 'Macabro', 18, 'published', '#e8e3d1', '#171313')
on conflict (id) do update set
  title = excluded.title,
  description = excluded.description,
  category = excluded.category,
  age_rating = excluded.age_rating,
  status = excluded.status,
  card_front_color = excluded.card_front_color,
  card_back_color = excluded.card_back_color;

insert into public.cards
  (edition_id, card_number, title, prompt, solution, sort_order, active)
values
  ('44444444-4444-4444-8444-444444444444', 1, 'Ganância Mortal',
   'Um jovem teve que morrer porque sempre queria mais.',
   'Numa danceteria, o jovem experimentou ecstasy e várias outras drogas. Ao longo da noite, enquanto dançava loucamente o tempo inteiro, ele foi consumindo cada vez mais pílulas. Por fim, ele morreu de cansaço.', 1, true),

  ('44444444-4444-4444-8444-444444444444', 2, 'O Combo',
   'Num restaurante próximo, quase todos os clientes que pediram o combo de quatro pratos certa noite tiveram que vomitar mais tarde.',
   'O estabelecimento ficava a bordo de um navio. Logo após o jantar, a maré ficou cada vez mais forte, fazendo com que os passageiros vomitassem um após o outro.', 2, true),

  ('44444444-4444-4444-8444-444444444444', 3, 'Fim da Sede',
   'Um homem morreu porque queria tomar uma Coca-Cola.',
   'O homem queria roubar uma latinha de Coca-Cola. Na tentativa de arrombar a máquina, ele a derrubou sobre si mesmo. O peso foi demais.', 3, true),

  ('44444444-4444-4444-8444-444444444444', 4, 'Fragmentos',
   'Quando um vidro se quebrou, um jovem morreu.',
   'O jovem era astronauta e estava em órbita em torno da Terra. Quando o vidro de seu ônibus espacial foi perfurado por um pedaço de lixo espacial, ele se despedaçou; e o jovem, sem proteção contra o frio congelante e sem oxigênio, morreu.', 4, true),

  ('44444444-4444-4444-8444-444444444444', 5, 'Reencontro',
   'Quando uma jovem finalmente reencontrou seu saudoso tio, que não via há muito tempo, ela ficou em choque.',
   'A jovem era estudante de medicina e, em virtude de seu curso, precisava se acostumar com a anatomia do ser humano. Quando viu seu tio morto deitado à sua frente, ela entrou em choque. Por um reencontro como esse ela não estava esperando.', 5, true),

  ('44444444-4444-4444-8444-444444444444', 6, 'Baleada',
   'Uma mulher foi baleada enquanto estava dirigindo. O carro estava fechado por dentro, e a Polícia não encontrou nenhum buraco de bala no carro.',
   'Quando a mulher foi baleada, ela estava num conversível com a capota aberta. A polícia nem precisou buscar por um buraco de bala.', 6, true),

  ('44444444-4444-4444-8444-444444444444', 7, 'O Tiroteio',
   'Um homem morreu num grande tiroteio, mas não foi atingido por nenhuma bala.',
   'Uma gangue de bandidos queria assaltar um banco no velho oeste. O problema é que o xerife da cidade era um pistoleiro temido e não poderia ser derrotado nem mesmo por uma gangue de bandidos. Como ele ia ao barbeiro todas as manhãs, os bandidos tiveram uma ideia. Enquanto o barbeiro fazia a barba do xerife com uma lâmina bem afiada, os bandidos começaram a atirar como loucos contra a barbearia. Com o susto, o barbeiro cortou de fora a fora o pescoço do xerife.', 7, true),

  ('44444444-4444-4444-8444-444444444444', 8, 'A Subida',
   'Um homem pagou caro quando decidiu ir ao trabalho com a própria vida.',
   'O homem era um mergulhador profissional e estava analisando, nas profundezas, uma canalização ilegal de uma indústria química conhecida. Subitamente, ele ficou com medo de que as substâncias venenosas pudessem lhe causar algum mal. Ao tentar subir rapidamente à superfície, ele entrou em pânico e acabou morrendo por doença de descompressão.', 8, true),

  ('44444444-4444-4444-8444-444444444444', 9, 'Aplauso',
   'O público aplaudia, ainda que um homem precisasse morrer.',
   'O homem era um guitarrista e morreu durante um de seus solos de guitarra. As cordas da guitarra conduziram subitamente uma corrente elétrica fatal. O público pensou que suas convulsões eram apenas parte do show e aplaudiu com emoção.', 9, true),

  ('44444444-4444-4444-8444-444444444444', 10, 'A Nadadora',
   'Ana foi nadar, ouviu um barulho e se afogou.',
   'Ana era uma nadadora cega que nadava todas as noites, por alguns minutos, num grande lago. Para encontrar seu caminho de volta, ela colocava um despertador às margens do lago e o programava para despertar após dez minutos. Certa noite, um bote passou ao longe. Nele, alguém tinha um despertador igual ao que Ana usava para se orientar no lago. Quando ele despertou, ela seguiu o barco, nadando cada vez mais para longe, até que não teve mais forças e se afogou.', 10, true),

  ('44444444-4444-4444-8444-444444444444', 11, 'O Inseto',
   'Um homem morreu por causa de um macaco, um livro e um inseto.',
   'O homem estava embaixo de seu carro tentando consertar um pequeno barulho. Como não era mecânico, ele levou o manual do carro para verificar qual poderia ser o problema. Ao tentar matar uma mosca que o incomodava na leitura, o homem acidentalmente acertou, com o livro, o macaco que sustentava o carro. O homem morreu esmagado pelo carro.', 11, true),

  ('44444444-4444-4444-8444-444444444444', 12, 'A Fatalidade',
   'Um toque declarou o fim de um homem.',
   'O homem era um policial que estava a trabalho com uma unidade especial prestes a atacar um depósito ilegal de armas. Durante a operação, quando seu celular tocou, o fator surpresa já não estava mais ao seu lado. O toque do celular transformou o policial num alvo fácil.', 12, true),

  ('44444444-4444-4444-8444-444444444444', 13, 'Ar Fresco',
   'Dois homens morreram porque queriam tomar um ar fresco.',
   'Em meio à neblina, os dois motoristas tiveram a mesma ideia. Eles queriam tomar um pouco de ar fresco abrindo a janela do carro. Por azar, ambos foram muito infelizes na escolha do momento de botar a cabeça para fora da janela, pois justamente naquela mesma hora eles estavam passando um pelo outro.', 13, true),

  ('44444444-4444-4444-8444-444444444444', 14, 'O Retorno',
   'Aconteceu um milagre. O coelhinho morto dos Souzas ressurgiu.',
   'Dois dias antes, os Souzas tinham enterrado seu coelho morto no quintal. No dia seguinte, o cão do vizinho desenterrou o animal morto e o levou ao seu dono. O dono pensou imediatamente que o cachorro havia matado o pobre coelhinho. Para tentar encobrir a fatalidade, o vizinho decidiu então lavar o animal morto e colocá-lo de volta em sua casinha.', 14, true),

  ('44444444-4444-4444-8444-444444444444', 15, 'A Senhora de Idade',
   'O fato de um homem ter engolido algo levou uma senhora de idade a ser multada.',
   'Na Europa, o homem negro sentou-se em frente à senhora de idade no bonde. A mulher o xingou em voz alta durante toda a viagem, dizendo que ele era um estrangeiro fedorento. O homem manteve a calma. Pouco antes de um fiscal entrar no bonde e chegar até a senhora de idade, o homem pegou o bilhete da mão dela, colocou-o na boca e o engoliu. Como nenhum outro passageiro fez questão de confirmar a história absurda da senhora de idade, o fiscal aplicou-lhe uma multa por viajar sem bilhete.', 15, true),

  ('44444444-4444-4444-8444-444444444444', 16, 'O Gravador',
   'Quando a polícia ligou um gravador no local do crime, ficou claro que um homem havia sido assassinado.',
   'O homem tinha em mãos um revólver e, à primeira vista, parecia um suicídio. Porém, quando a polícia ligou o gravador e ouviu uma mensagem de despedida seguida de um tiro, estava claro que alguém havia rebobinado a gravação para aquele ponto específico e, portanto, não poderia se tratar de um suicídio.', 16, true),

  ('44444444-4444-4444-8444-444444444444', 17, 'Reconciliação',
   'Eva conseguiu sobreviver por pouco, com um olho roxo e um dente a menos, a uma reconciliação com seu marido.',
   'Por causa de uma briga feia com o marido, Eva decidiu sair imediatamente do avião que já estava pronto para decolar. Demorou um pouco até que a tripulação de bordo encontrasse e lhe entregasse a bagagem. Devido ao incidente, a decolagem do avião foi atrasada, e o piloto não conseguiu mais autorização de decolagem durante todo o dia. Como todos os hotéis das redondezas estavam lotados, os passageiros tiveram que passar a noite no aeroporto. Na manhã seguinte, quando os passageiros se dirigiam para o avião, Eva apareceu e decidiu que queria pegar o voo. Ela havia se reconciliado com o marido. Os passageiros então ficaram enfurecidos e atacaram Eva.', 17, true),

  ('44444444-4444-4444-8444-444444444444', 18, 'Anotações',
   'Pelo fato de um homem não ter anotado algo, outro homem morreu.',
   'O homem estava dirigindo bêbado e foi parado por um policial. Por já ser tarde da noite, o policial prendeu o homem numa cela isolada que já não era mais utilizada, mas se esqueceu de anotar esse procedimento. Como o policial viajou de férias na manhã seguinte, seu erro foi verificado apenas dez dias depois, quando chegou à delegacia uma informação de pessoa desaparecida e um colega se lembrou do homem bêbado. Porém, para o prisioneiro não havia mais salvação.', 18, true),

  ('44444444-4444-4444-8444-444444444444', 19, 'Brincadeira Espinhosa',
   'Numa festa entediante, um dos convidados quis mudar o rumo das coisas. O resultado da empreitada foi horrível para o convidado.',
   'O convidado quis engolir vivo um peixe de dez centímetros do aquário do anfitrião. Quando ele colocou o peixe na boca, este abriu sua barbatana dorsal e o convidado se sufocou com o peixe preso na garganta.', 19, true),

  ('44444444-4444-4444-8444-444444444444', 20, 'Colesterol',
   'Devido a um alto nível de colesterol, um assassinato horrível foi resolvido.',
   'Uma mulher matou seu marido porque ele a traíra com outra mulher. Para tentar se desfazer do cadáver, a mulher deu o corpo às piranhas que o marido mantinha em seu aquário. Um vizinho expressou suas suspeitas e, por fim, a polícia acabou investigando também os peixes. O alto nível de colesterol, que afetava o homem há muito tempo, foi transferido para os peixes e acabou condenando a esposa.', 20, true),

  ('44444444-4444-4444-8444-444444444444', 21, 'O Joelho',
   'Por culpa de seu joelho, uma mulher perdeu um milhão de dólares.',
   'A mulher deveria resgatar seu prêmio da loteria em Nova Iorque. Há quase um ano, ela havia comprado um bilhete nas lojas do aeroporto de Nova Iorque, mas encontrou apenas agora o bilhete, dois dias antes do fim do prazo para o resgate. Quando ela tentou fazer o check-in em São Francisco para resgatar o dinheiro em Nova Iorque, os seguranças do aeroporto não a deixaram passar. Ela havia feito uma cirurgia e colocado uma placa de metal no joelho há pouco tempo. O detector de metal soou o alarme, e os seguranças não acreditaram em sua história. Por fim, o avião partiu sem ela, e o bilhete perdeu sua validade.', 21, true),

  ('44444444-4444-4444-8444-444444444444', 22, 'Saúde',
   'Uma mulher morreu com a saúde perfeita.',
   'Em uma consulta de rotina no hospital, a mulher foi diagnosticada com HIV. Para assegurar-se, ela realizou um exame de sangue para uma segunda opinião o mais rapidamente possível. Porém, na consulta seguinte, ela descobriu que sua amostra de sangue havia sido trocada. Ela gozava de uma saúde perfeita. Mas já era tarde, pois o assassino estava à sua espera em frente ao hospital e cumpriu com seu contrato.', 22, true),

  ('44444444-4444-4444-8444-444444444444', 23, 'Paradoxo',
   'Um senhor de idade pagou por um carro que nem mesmo queria comprar.',
   'O filho do senhor de idade estava tentando estacionar sua grande Mercedes, quando um jovem chegou e colocou a vaga bem diante de seu nariz. Com um ar provocador, o jovem comentou: “É preciso ser jovem e rápido.” O senhor de idade nem pensou duas vezes: engatou a ré e arremessou seu carro várias vezes contra o outro carro, até transformá-lo em sucata. Em seguida, ele simplesmente disse ao jovem perplexo: “É preciso ser rico”, e pagou pelo prejuízo com dinheiro vivo.', 23, true),

  ('44444444-4444-4444-8444-444444444444', 24, 'Falta de Educação',
   'À meia-noite em ponto, uma porta se abriu, e um grito estridente pôde ser ouvido. Alguém morreu de forma sobrenatural.',
   'Um vampiro de baixa escolaridade viajou para um lugar próximo ao círculo polar num vagão-dormitório com janelas escurecidas. Quando saiu para procurar por uma vítima de sangue fresco e delicioso, ele deparou-se miseravelmente com a luz do sol da meia-noite.', 24, true),

  ('44444444-4444-4444-8444-444444444444', 25, 'Inteligente de Morrer',
   'David teve que morrer, pois ficou mais inteligente.',
   'David foi considerado culpado de um assassinato e condenado à morte no estado da Virgínia (EUA). Inicialmente, ele não podia ser executado, pois seu QI era de apenas 59. Com o passar do tempo, seu QI aumentou finalmente para 70, e a sentença pôde ser cumprida. Os psicólogos atribuíram esse aumento ao contato frequente de David com seu advogado.', 25, true),

  ('44444444-4444-4444-8444-444444444444', 26, 'O Chamado',
   'Apesar de Antônia não ter dito uma palavra, ela pôde finalmente dormir após um telefonema.',
   'O vizinho de quarto de Antônia, no hotel, roncava tão alto que ela precisou acordá-lo no meio da noite. Ela telefonou para ele e, depois que ele acordou com o toque do telefone, ela pôde finalmente dormir sem maiores incômodos.', 26, true),

  ('44444444-4444-4444-8444-444444444444', 27, 'O Drama',
   'Um conflito dramático destruiu um quarto da humanidade.',
   'Quando Caim matou Abel, um quarto da humanidade morreu. Os dois eram os únicos filhos de Adão e Eva.', 27, true),

  ('44444444-4444-4444-8444-444444444444', 28, 'O Gato',
   'Um gato morreu porque uma senhora de idade quis ajudar.',
   'O gato caiu na banheira e ficou todo encharcado. A senhora de idade quis ajudar e o colocou no micro-ondas para secar.', 28, true),

  ('44444444-4444-4444-8444-444444444444', 29, 'Picadas',
   'Um homem ficou completamente chocado, pois as picadas eram piores do que ele imaginava.',
   'O homem havia passado as férias na África e acabou levando várias picadas. De volta em casa, as picadas começaram a inchar, e ele passou a tratá-las com cremes de todos os tipos possíveis. Certa manhã, quando ele se olhou no espelho e apalpou as picadas inchadas, vários vermes saíram de dentro delas.', 29, true),

  ('44444444-4444-4444-8444-444444444444', 30, 'Água Curadora',
   'Após um homem colocar seu dedo ensanguentado alguns segundos sob a água, o corte já não podia mais ser visto.',
   'O homem havia se cortado na floresta com uma planta desconhecida. Quando ele colocou o dedo ensanguentado na água do rio para aliviar a dor, as piranhas famintas devoraram toda a carne de toda a mão, deixando apenas os ossos à vista. O corte original já não podia mais ser visto.', 30, true),

  ('44444444-4444-4444-8444-444444444444', 31, 'O Infarto',
   'Quando uma mão se moveu, um homem ficou tão apavorado que chegou a ter um infarto cardíaco.',
   'O homem havia trabalhado vários anos como motorista de carro fúnebre. Como a empresa em que trabalhava faliu, ele reiniciou sua carreira como motorista de táxi. Em sua primeira corrida, o cliente havia ficado a viagem inteira sem falar uma palavra e, quando o motorista sentiu a mão no ombro e ouviu o pedido para que parasse o táxi, o susto foi tão grande que quem parou foi o seu coração.', 31, true),

  ('44444444-4444-4444-8444-444444444444', 32, 'Congelada',
   'Em meio a um pequeno bosque, uma jovem estava suspensa e congelada.',
   'A jovem estava andando de paraglider. No mesmo dia, ela havia se deparado com uma tempestade de gelo. A mudança térmica foi tão brusca que ela foi sugada como um grão de poeira por uma nuvem a vinte quilômetros de altitude e novamente ejetada para o chão.', 32, true),

  ('44444444-4444-4444-8444-444444444444', 33, 'O Mar',
   'Nas proximidades de um recife de corais apareceu um homem juntamente com um cão, ambos mortos.',
   'O homem quis pescar nos recifes com dinamite. Quando ele arremessou a banana de dinamite na água, o cachorro veio por trás e pulou para pegar o bastão. Quando o cão voltou para o barco com o explosivo na boca, este explodiu e matou ambos.', 33, true),

  ('44444444-4444-4444-8444-444444444444', 34, 'A Pane',
   'Quando uma mulher foi procurar refúgio na casa de um agricultor à noite, após uma pane, ela quase morreu.',
   'A mulher negra buscava refúgio por uma noite, pois estava numa autoestrada sem fim nos EUA quando teve uma pane no motor de seu carro, de modo que certamente não conseguiria ir mais adiante naquele momento. Quando ela foi para a cama, uma porta do armário se abriu ao acaso. A mulher se apavorou quando viu uma roupa do Ku-Klux-Klan pendurada na porta. A mulher fugiu imediatamente pela janela.', 34, true),

  ('44444444-4444-4444-8444-444444444444', 35, 'A Porta',
   'Quando uma mulher abriu uma porta, ela soube imediatamente quem havia matado seu marido.',
   'Na metade do século XVIII, havia um carrasco em todas as cidades. Quando a mulher (que vivia nessa época) foi pela primeira vez na casa de seu novo pretendente, ela encontrou atrás de uma porta de armário um capuz de carrasco. Esse mesmo capuz fora usado pelo carrasco que enforcara seu marido um ano antes.', 35, true),

  ('44444444-4444-4444-8444-444444444444', 36, 'Buraco na Cabeça',
   'Dois homens estão deitados no chão, cada um com um buraco na cabeça. Um deles ainda segura um revólver em mãos.',
   'Os dois homens eram exploradores polares e estavam em uma caverna de gelo. Durante uma discussão, um deles disparou o revólver e atingiu o outro na cabeça. O estrondo soltou uma grande estalactite de gelo do teto, que perfurou a cabeça do atirador.', 36, true),

  ('44444444-4444-4444-8444-444444444444', 37, 'Sob as Palmeiras',
   'O sonho de um homem era viver sob as palmeiras. Infelizmente, ele se esqueceu do gato.',
   'O homem havia se casado com uma mulher rica. Porém, a lua de mel não foi nada do que ele havia planejado, pois ele queria o dinheiro dela para viver sem preocupações sob as palmeiras. Quando ele finalmente partiu para o ato e cimentou sua esposa junto com o gato no porão, parecia que tudo estava dando certo. Quando a polícia fez uma busca minuciosa na casa, a parede miou. O gato ainda havia sobrevivido, e o assassino acabou atrás das grades pelo resto de sua vida.', 37, true),

  ('44444444-4444-4444-8444-444444444444', 38, 'O Chefe Terrível',
   'Um homem foi despedido por ter ligado de manhã para o chefe para contar algo importante.',
   'O homem era vigia noturno. Ele havia sonhado que seu chefe iria morrer num acidente de carro na manhã do dia seguinte. O chefe seguiu o conselho e foi de bicicleta, mas também enviou seu motorista com o carro na frente. De fato, aconteceu um acidente horrível, no qual o motorista morreu. Em seguida, o chefe despediu o vigia noturno, pois este havia dormido no trabalho.', 38, true),

  ('44444444-4444-4444-8444-444444444444', 39, 'O Shopping Center',
   'Uma mulher foi para um shopping center. Logo em seguida, sua casa foi completamente revirada.',
   'A mulher teve que ir duas vezes ao shopping no mesmo dia. Na primeira visita, ela precisou ir ao banheiro durante as compras. Lá, sua bolsa foi roubada pela fresta sob a porta do banheiro. Por sorte, a mulher havia deixado uma cópia da chave com sua vizinha, então ela ainda podia entrar em casa. Logo depois, ela recebeu uma ligação do shopping: sua bolsa fora recuperada juntamente com o conteúdo. Infelizmente, a ligação era falsa. Quando ela perguntou no shopping center, ninguém estava sabendo de nada. Ao voltar para casa, ela percebeu que o apartamento havia sido revirado — trabalho completo!', 39, true),

  ('44444444-4444-4444-8444-444444444444', 40, 'Fora de Serviço 2',
   'Fátima chega ao trabalho e encontra o elevador fora de serviço. Naquela noite, ela presencia um genocídio.',
   'Fátima trabalhava em um laboratório no subterrâneo, onde conduzia uma pesquisa de alta periculosidade, com colônias de bactérias mutantes vivas dentro de órgãos humanos. O controle de temperatura do ambiente da pesquisa era bem rigoroso, e, sem o elevador, Fátima não conseguiu acessar as salas a tempo de regulá-lo. As milhares de colônias de bactérias morreram com o passar das horas.', 40, true),

  ('44444444-4444-4444-8444-444444444444', 41, 'O Pulo',
   'Um homem deu um pulo para as profundezas. Após algumas horas, ele estava morto.',
   'O homem era novato numa plataforma de petróleo e quis tomar um banho de mar. Para tal, ele pulou da plataforma. Quando percebeu que não havia nenhuma possibilidade de subir de volta, já era tarde.', 41, true),

  ('44444444-4444-4444-8444-444444444444', 42, 'O Cego',
   'Um cego correndo sem dificuldades em meio aos escombros poupou a vida de uma mulher.',
   'Numa cidade bombardeada, o cego tateava em meio aos escombros carregando uma carta. A mulher prestativa se ofereceu para levar a carta ao seu destino. Quando ela olhou novamente para o cego, este já estava correndo para longe, sem nenhum problema. Sentindo-se enganada, ela se dirigiu à polícia, que encontrou um grande armazém de carne no endereço indicado. As análises revelaram que se tratava de carne humana. Com isso, o conteúdo da carta fazia todo sentido: “O portador desta carta é a minha última entrega.”', 42, true),

  ('44444444-4444-4444-8444-444444444444', 43, 'O Atalho',
   'Um homem pegou um atalho e morreu.',
   'O homem bêbado quis encurtar sua volta para casa passando pelo cemitério. Como estava chovendo, ele não percebeu uma sepultura recém-aberta e caiu dentro dela. Logo ele ouviu uma voz ao seu lado: “Você não vai sair vivo desta.” Com o susto, ele teve um infarto. Um pouco antes, outro homem havia caído no mesmo túmulo e já havia tentado sair de todas as formas possíveis, sem sucesso.', 43, true),

  ('44444444-4444-4444-8444-444444444444', 44, 'O Telefone',
   'Uma mulher morreu porque tentou pegar o telefone durante a madrugada.',
   'A mulher estava deitada na cama, completamente bêbada, quando recebeu uma ligação a altas horas. Em sua tentativa de pegar o telefone, ela pegou sem querer o revólver, que estava bem ao lado do telefone, sobre a mesa. Houve um disparo acidental que a acertou fatalmente.', 44, true),

  ('44444444-4444-4444-8444-444444444444', 45, 'Muito Dinheiro',
   'Uma mulher achou mil reais em um livro e suicidou-se desesperadamente.',
   'A mulher, que era escritora, havia publicado seu primeiro livro um ano atrás e o doou à biblioteca pública. Ela deixou entre as páginas um prêmio de mil reais para o seu primeiro leitor. Um ano mais tarde, ela pegou o livro na prateleira e encontrou os seus próprios mil reais dentro dele. Estava claro que ninguém havia se interessado pelo livro, e, no desespero, ela tomou uma overdose de pílulas para dormir.', 45, true),

  ('44444444-4444-4444-8444-444444444444', 46, 'Morte ao Pressionar um Botão',
   'Uma mulher pressionou um botão. Por causa disso, alguém perdeu a vida de forma trágica.',
   'Durante uma apresentação de circo, o engolidor de espadas pediu a uma mulher na plateia que retirasse de sua garganta o guarda-chuva que ele havia engolido. Com esse novo número, o engolidor de espadas queria ficar famoso. Porém, ao tentar retirar o guarda-chuva, a mulher pressionou sem querer o botão de abrir. O engolidor de espadas sofreu uma horrível asfixia.', 46, true),

  ('44444444-4444-4444-8444-444444444444', 47, 'A Perseguição',
   'Numa perseguição implacável, um homem estava entre uma viatura de polícia e o caminhão dos bombeiros. Subitamente, a caçada teve um fim.',
   'O homem estava sentado num carrossel infantil entre seus filhos.', 47, true),

  ('44444444-4444-4444-8444-444444444444', 48, 'Burrice',
   'Um homem estava sentado num barco. Ao seu lado estava um homem morto. Nenhum dos dois era muito inteligente.',
   'Os dois homens saíram de barco para praticar pesca elétrica num lago. Um deles resolveu mijar na água no momento em que o outro havia acabado de colocar o equipamento na água e ligar a corrente elétrica.', 48, true),

  ('44444444-4444-4444-8444-444444444444', 49, 'Morte Lenta',
   'Um homem não tinha nenhum problema de saúde. Ainda assim, certo dia ele pereceu em plena luz do dia.',
   'O homem era um boneco de neve exposto ao sol da primavera.', 49, true),

  ('44444444-4444-4444-8444-444444444444', 50, 'O Transporte',
   'Dois homens não conseguiram transportar a mercadoria roubada para fora do canteiro de obras.',
   'Os dois homens não haviam pensado que os valiosos fios de cobre, que eles queriam roubar, já estavam eletrificados. Quando eles tocaram nos fios, já era tarde — eram cabos de alta tensão.', 50, true)
on conflict (edition_id, card_number) do update set
  title = excluded.title,
  prompt = excluded.prompt,
  solution = excluded.solution,
  sort_order = excluded.sort_order,
  active = excluded.active;
